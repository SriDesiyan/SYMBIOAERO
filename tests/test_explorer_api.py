"""Loopback explorer routes and conversion of a job's own registered cameras."""
import json
import uuid

from fastapi.testclient import TestClient
import numpy as np
from PIL import Image
import pytest

from mac_server import create_app


@pytest.fixture
def project(tmp_path):
    job_id = str(uuid.uuid4())
    out = tmp_path/job_id/"output"
    (out/"frames").mkdir(parents=True)
    (out.parent/"job.json").write_text(json.dumps(dict(id=job_id, state="complete", owner="alice")))
    # Not all sampled frames registered. Pose order follows the report, not JPEG numbering.
    for index in [1, 4]:
        Image.new("RGB", (320, 180)).save(out/"frames"/f"frame_{index:05d}.jpg")
    report = dict(schema="symbioaero.stereo.v1", keyframes=2, frames=[dict(index=1), dict(index=4)],
                  trajectory=[dict(frame=i, position=[0, 0, i]) for i in range(2)])
    (out/"report.json").write_text(json.dumps(report))
    poses = np.stack([np.eye(4), np.eye(4)])
    poses[1,2,3] = 1
    intrinsics = np.array([[[250,0,160],[0,250,90],[0,0,1]]]*2)
    np.savez_compressed(out/"camera_poses.npz", camera_to_world=poses, intrinsics=intrinsics)
    return out, f"/api/jobs/{job_id}/assets/cameras.json"


def test_camera_frames_and_intrinsics(project, tmp_path):
    out, route = project
    with TestClient(create_app(tmp_path), base_url="http://127.0.0.1") as client:
        result = client.get(route)
        assert result.status_code == 200
        assert result.headers["cache-control"] == "no-store"
        frames = result.json()["cameras"]
        assert len(frames) == 2
        assert frames[1] == dict(matrix=[1,0,0,0, 0,1,0,0, 0,0,1,1],
                                 intrinsics=[[250,0,160],[0,250,90],[0,0,1]], width=320, height=180)
        report = json.loads((out/"report.json").read_text())
        report["schema"] = "sih3d.gpu-run.v2"
        (out/"report.json").write_text(json.dumps(report))
        frames = client.get(route).json()["cameras"]
        assert all(frame["width"] is None and frame["height"] is None for frame in frames)


def test_refuse_unknown_mismatched_or_corrupt_cameras(project, tmp_path):
    out, route = project
    with TestClient(create_app(tmp_path), base_url="http://127.0.0.1") as client:
        assert client.get(route.replace(out.parent.name, str(uuid.uuid4()))).status_code == 404
        assert client.get(route, headers={"Origin":"https://example.org"}).status_code == 403
        report = json.loads((out/"report.json").read_text())
        report["trajectory"].reverse()
        (out/"report.json").write_text(json.dumps(report))
        assert client.get(route).status_code == 422
        (out/"camera_poses.npz").write_bytes(b"truncated")
        assert client.get(route).status_code == 422
        (out/"camera_poses.npz").unlink()
        assert client.get(route).status_code == 404


def test_public_api_does_not_publish_new_route(project, tmp_path):
    _, route = project
    app = create_app(tmp_path, public_project="test", verify_token=lambda token: "alice")
    with TestClient(app) as client:
        assert client.get(route, headers={"Authorization":"Bearer test"}).status_code == 404


def test_explorer_and_studio_aliases(tmp_path, monkeypatch):
    site = tmp_path/"viewer/dist/client"
    site.mkdir(parents=True)
    (site/"index.html").write_text("Explorer")
    (site/"dashboard.html").write_text("Studio")
    monkeypatch.setattr("mac_server.ROOT", tmp_path)
    with TestClient(create_app(tmp_path/"jobs"), base_url="http://localhost") as client:
        for path in ["/", "/explore", "/explore.html", "/workspace", "/workspace.html"]:
            assert client.get(path).text == "Explorer"
        for path in ["/engine", "/studio", "/history", "/history.html", "/studio.html"]:
            assert client.get(path).text == "Studio"
