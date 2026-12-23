"""Bounded desktop VF2 execution. All geometry comes from the submitted frames."""
from pathlib import Path
import sys
import time

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import mac_reconstruct as worker
from ingest_telemetry import load_samples, to_frames, write_csv
from sih3d.ingest import probe_video


def validate(args, out, warnings):
    try:
        video = probe_video(args.video)
    except RuntimeError as exc:
        raise ValueError("Could not decode video. Try an H.264 MP4 or a supported MOV file.") from exc
    if not np.isfinite(video.fps) or video.duration_s > 1800 or video.frame_count > 300000:
        raise ValueError("Split the video into clips under 30 minutes and 300,000 frames.")
    if video.frame_count < 4:
        raise ValueError("At least four overlapping video frames are required.")
    if args.telemetry:
        _, samples = load_samples(str(args.telemetry), video.fps)
        rows = to_frames(samples, video.frame_count, video.fps)
        start, end = rows["span"]
        if start > .1 or end < (video.frame_count-1)/video.fps - .1:
            raise ValueError("Telemetry must cover the sampled video. Trim the video or synchronize the log.")
        if samples["alt"] is None or np.isfinite(samples["alt"]).sum() < 2:
            raise ValueError("Georeferencing needs absolute altitude. Remove the log to reconstruct in local coordinates.")
        if samples["absolute"] and samples.get("video_start") is None:
            warnings.append("The first GPS timestamp was treated as video start. Verify synchronization.")
        args.telemetry = out/"telemetry_v2.csv"
        write_csv(rows, args.telemetry)


def solve(out, frames):
    import pycolmap as col
    database = out/"features.db"
    reader = col.ImageReaderOptions()
    reader.camera_model = "PINHOLE" if "input_intrinsics" in frames[0] else "SIMPLE_PINHOLE"
    if "input_intrinsics" in frames[0]:
        k = np.array(frames[0]["input_intrinsics"])
        reader.camera_params = ",".join(map(str, (k[0,0], k[1,1], k[0,2], k[1,2])))
    extraction = col.FeatureExtractionOptions()
    extraction.num_threads = 4
    extraction.sift.max_num_features = 4096
    col.extract_features(database, out/"frames", camera_mode=col.CameraMode.SINGLE,
                         reader_options=reader, extraction_options=extraction, device=col.Device.cpu)
    worker.progress(out, "Camera estimation", 2/7, "Matching neighboring frames")
    pairing = col.SequentialPairingOptions()
    pairing.overlap = min(8, len(frames))
    matching = col.FeatureMatchingOptions()
    matching.num_threads = 4
    col.match_sequential(database, matching_options=matching, pairing_options=pairing, device=col.Device.cpu)
    options = col.IncrementalPipelineOptions()
    options.num_threads = 4
    options.multiple_models = False
    options.min_model_size = 4
    options.ba_refine_focal_length = "input_intrinsics" not in frames[0]
    worker.progress(out, "Camera estimation", 2/7, "Triangulating tracks and refining camera poses")
    models = col.incremental_mapping(database, out/"frames", out/"sparse", options=options)
    if not models:
        raise ValueError("Could not solve cameras. Use overlapping, well-lit views with sideways movement or sample more frames.")
    model = max(models.values(), key=lambda m: m.num_reg_images())
    images = sorted(model.images.values(), key=lambda im: im.name)
    if len(images) < 4 or model.num_points3D() < 50:
        raise ValueError("Insufficient 3D tracks. Choose footage with more overlap and parallax.")
    selected = [frames[int(Path(im.name).stem.split("_")[-1])] for im in images]
    poses = np.stack([np.linalg.inv(np.vstack([im.cam_from_world().matrix(), [0,0,0,1]])) for im in images])
    # Local view looking down -Z, with the first camera centered at the origin.
    poses = np.diag([1.,-1.,-1.,1.]) @ np.linalg.inv(poses[0]) @ poses
    k = model.cameras[images[0].camera_id].calibration_matrix()
    tracks = []
    for im in images:
        ids = [p.point3D_id for p in im.points2D if p.has_point3D()]
        xyz = np.array([model.points3D[i].xyz for i in ids])
        m = im.cam_from_world().matrix()
        tracks.append((set(ids), np.percentile(xyz @ m[2,:3]+m[2,3], [3,97])))
    return selected, poses, k, tracks


def stereo(left, right, first, second, k, bounds, step):
    """Forward/backward pixel tracks, two-ray triangulation and reprojection checks."""
    gray = [cv2.cvtColor(img, cv2.COLOR_BGR2GRAY) for img in (left, right)]
    y, x = np.mgrid[step//2:left.shape[0]:step, step//2:left.shape[1]:step]
    a = np.column_stack([x.ravel(), y.ravel()]).astype(np.float32)
    settings = dict(winSize=(15,15), maxLevel=4, criteria=(3,20,.01))
    b, ok, err = cv2.calcOpticalFlowPyrLK(*gray, a, None, **settings)
    back, reverse, _ = cv2.calcOpticalFlowPyrLK(*gray[::-1], b, None, **settings)
    mask = (ok.ravel()>0) & (reverse.ravel()>0) & (err.ravel()<16) & (np.linalg.norm(back-a,axis=1)<.8)
    p, q = [k @ np.linalg.inv(pose)[:3] for pose in (first, second)]
    h = cv2.triangulatePoints(p, q, a.T, b.T).T.astype(float)
    with np.errstate(divide="ignore", invalid="ignore"):
        h /= h[:,3:4]
        u, v = h @ p.T, h @ q.T
        depth = u[:,2]
        for observed, projected in ((a,u),(b,v)):
            mask &= np.linalg.norm(projected[:,:2]/projected[:,2:] - observed, axis=1) < 1.0
    baseline = np.linalg.norm(first[:3,3]-second[:3,3])
    mask &= (depth > max(bounds[0]*.7, 0)) & (depth < min(bounds[1]*1.3, baseline*120)) & (v[:,2]>0)
    mask &= np.isfinite(h).all(axis=1)
    mask = mask.reshape(x.shape)
    mask &= cv2.boxFilter(mask.astype(np.float32), -1, (3,3)) >= .55
    return dict(points=h[:,:3].reshape(*x.shape,3).astype(np.float32), depth=depth.reshape(x.shape),
                color=left[y,x,::-1].copy(), mask=mask, intrinsics=k)


def reconstruct(args, out, warnings, begin):
    cv2.setNumThreads(4)
    worker.progress(out, "Frame extraction", 1/7, f"Sampling up to {args.max_frames} views")
    frames, video, info = worker.extract(args, out)
    worker.progress(out, "Camera estimation", 2/7, f"Extracting features from {len(frames)} views")
    selected, poses, k, tracks = solve(out, frames)
    if len(selected) != len(frames):
        warnings.append(f"Only {len(selected)} of {len(frames)} frames registered in the connected model.")
    args.arbitrary_scale = True
    geo = worker.georeference(args, video, selected, poses, warnings)
    kept = {}
    for i, frame in enumerate(selected):
        worker.progress(out, "Depth estimation", (3+i/len(selected))/7, f"Triangulating view {i+1} of {len(selected)}")
        choices = [j for j in range(max(0,i-3), min(len(selected),i+4)) if j!=i]
        j = max(choices, key=lambda j: len(tracks[i][0] & tracks[j][0]))
        left, right = [cv2.imread(selected[t]["path"]) for t in (i,j)]
        step = max(2, round(max(left.shape[:2])/args.size),
                   int(np.ceil(np.sqrt(left.shape[0]*left.shape[1]*len(selected)/1800000))))
        kept[i] = stereo(left, right, poses[i], poses[j], k, tracks[i][1], step)
    count = sum(int(d["mask"].sum()) for d in kept.values())
    if count < 100:
        raise ValueError("Too few consistent depth samples. Increase overlap or use a slower flight.")
    worker.progress(out, "Point cloud fusion", 4/7, f"Combining {count:,} supported depth samples")
    voxel = .035 if geo else max(.0001, np.median([v[1][0] for v in tracks])*.002)
    mesh, points, artifacts = worker.export_views(out, kept, selected, poses, geo, voxel=voxel, stride=1, local=True)
    if not geo:
        warnings.append("Scale and orientation are relative to the first camera. Distances are in local units.")
    report = dict(schema="symbioaero.stereo.v1", input=info, device="CPU", model="COLMAP + optical flow stereo",
                  coordinate_system=f"EPSG:{geo['epsg']} local offset" if geo else "Local coordinates · arbitrary scale",
                  georeferenced=bool(geo), utm_origin=geo["origin"].tolist() if geo else None,
                  gps_fit_residual=geo["gps_fit"] if geo else None, calibration_used=bool(args.calibration),
                  keyframes=len(selected), points=len(points), triangles=len(mesh.faces), runtime_s=time.monotonic()-begin,
                  frames=[{k:v for k,v in f.items() if k!="path"} for f in selected],
                  trajectory=[dict(frame=i,position=p[:3,3].tolist()) for i,p in enumerate(poses)],
                  artifacts=artifacts+["report.json"], warnings=warnings+["Accuracy has not been independently evaluated."])
    worker.write_json(out/"report.json",report)
    worker.progress(out,"Complete",1,f"{len(points):,} points and {len(mesh.faces):,} triangles")


def run_local(args):
    begin = time.monotonic()
    for name in ("video","telemetry","calibration","output"):
        if getattr(args,name):
            setattr(args,name,Path(getattr(args,name)).resolve())
    out = args.output
    out.mkdir(parents=True,exist_ok=True)
    if any(out.iterdir()):
        raise ValueError("Use a new, empty output directory.")
    args.max_frames = min(96, args.keyframes)
    warnings = []
    try:
        worker.progress(out,"Video validation",0,"Checking video and telemetry")
        if args.max_frames < 4 or not 128 <= args.size <= 518:
            raise ValueError("Choose at least four frames and an image size between 128 and 518.")
        validate(args, out, warnings)
        if args.engine == "neural":
            import torch
            args.overlap = 2
            args.window = 4
            if torch.cuda.is_available():
                free, _ = torch.cuda.mem_get_info()
                if free < 6*1024**3:
                    raise RuntimeError("Insufficient free GPU memory for MapAnything. Close other GPU apps or retry with CPU stereo.")
                args.window = 3 if free < 8*1024**3 else 4 if free < 12*1024**3 else 6
            args.local_validated = True
            args.local_warnings = warnings
            worker.run(args)
        else:
            reconstruct(args,out,warnings,begin)
    except Exception as exc:
        message = str(exc)
        if "out of memory" in message.lower():
            message = "Out of memory. Retry with CPU stereo, fewer frames or a smaller image size."
        worker.progress(out,"Failed",0,message)
        raise
