"""VF2 desktop path and saved-input retry regression tests."""
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
import sys
import time

import numpy as np
import pytest
from fastapi.testclient import TestClient

import mac_reconstruct as worker
from mac_server import create_app

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"vf2"))
from local_pipeline import validate, stereo
from sih3d.ingest import VideoInfo


def test_gpx_time_alignment_and_missing_altitude(tmp_path):
    video=VideoInfo(Path("flight.mov"),30,10,3840,2160,3)
    args=SimpleNamespace(video=video.path,telemetry=tmp_path/"track.gpx")
    points="".join(f'<trkpt lat="47.{i}" lon="8.1"><ele>400</ele><time>2025-01-01T00:00:0{i}Z</time></trkpt>' for i in range(4))
    args.telemetry.write_text("<gpx>"+points+"</gpx>")
    with patch("local_pipeline.probe_video",return_value=video):
        warnings=[]
        validate(args,tmp_path,warnings)
        assert len(args.telemetry.read_text().splitlines())==31
        assert warnings
        args.telemetry=tmp_path/"track.gpx"
        args.telemetry.write_text("<gpx>"+points.replace("<ele>400</ele>","")+"</gpx>")
        with pytest.raises(ValueError,match="absolute altitude"):
            validate(args,tmp_path,[])


def test_static_views_cannot_generate_depth():
    image=np.zeros((128,192,3),np.uint8)
    k=np.array([[140,0,96],[0,140,64],[0,0,1.]])
    result=stereo(image,image,np.eye(4),np.eye(4),k,[1,2],4)
    assert not result["mask"].any()


def test_invalid_clip_fails_and_retry_is_isolated(tmp_path):
    with TestClient(create_app(tmp_path),base_url="http://127.0.0.1") as api:
        token=api.get("/api/health").json()["session"]
        headers={"X-SIH3D-Session":token}
        files={"video":("invalid.mov",b"not video"),"telemetry":("flight.gpx",b"<gpx/>")}
        first=api.post("/api/jobs",headers=headers,files=files,data={"engine":"local"})
        assert first.status_code==202
        def failed(response):
            folder=tmp_path/response.json()["id"]
            url="/api/jobs/"+folder.name
            for _ in range(200):
                value=api.get(url).json()
                if value["state"]=="failed":break
                time.sleep(.1)
            assert value["state"]=="failed" and "decode" in value["message"]
            assert api.get(url+"/assets/reconstruction_mesh.glb").status_code==404
            return folder,url
        source,url=failed(first)
        assert api.post(url+"/retry").status_code==403
        second=api.post(url+"/retry",headers=headers)
        assert second.status_code==202
        other,_=failed(second)
        assert other!=source
        assert (other/"telemetry.gpx").read_bytes()==b"<gpx/>"
        assert (source/"input.mov").read_bytes()==(other/"input.mov").read_bytes()


def test_job_preserves_existing_output(tmp_path):
    from local_pipeline import run_local
    worker.write_json(tmp_path/"report.json",{"keep":True})
    args=SimpleNamespace(video="video.mov",output=tmp_path,calibration=None,telemetry=None)
    with pytest.raises(ValueError,match="empty"):
        run_local(args)
    assert "keep" in (tmp_path/"report.json").read_text()
