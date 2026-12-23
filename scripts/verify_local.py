"""Exercise an actual clip through the local API. Retain its project for viewer inspection."""
from pathlib import Path
import sys
import tempfile
import time
import cv2
import numpy as np
import trimesh
from fastapi.testclient import TestClient

root = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from mac_server import create_app

with tempfile.TemporaryDirectory() as tmp, TestClient(create_app(),base_url="http://127.0.0.1") as api:
    source=cv2.VideoCapture(str(root/"viewer/assets/latest/flight-preview.mp4"))
    source.set(cv2.CAP_PROP_POS_FRAMES,300)
    clip=Path(tmp)/"Zurich-flight.mp4"
    writer=cv2.VideoWriter(str(clip),cv2.VideoWriter_fourcc(*"mp4v"),30,(1280,720))
    for _ in range(150):
        ok,frame=source.read()
        assert ok
        writer.write(frame)
    writer.release()
    source.release()
    session=api.get("/api/health").json()
    print(session["device"],session["ready"])
    with clip.open("rb") as data:
        res=api.post("/api/jobs",files={"video":(clip.name,data)},data={"max_frames":16,"size":350,"engine":"local"},
                     headers={"X-SIH3D-Session":session["session"]})
    res.raise_for_status()
    url="/api/jobs/"+res.json()["id"]
    print(url)
    for _ in range(300):
        job=api.get(url).json()
        if job["state"]!="running": break
        time.sleep(1)
    print(job)
    if job["state"]!="complete":
        print((root/"runs-mac/jobs"/job["id"]/"worker.log").read_text(encoding="utf8",errors="replace")[-1400:])
        raise SystemExit(1)
    report=api.get(url+"/assets/report.json").json()
    for name in report["artifacts"]:
        result=api.get(url+"/assets/"+name)
        result.raise_for_status()
        assert result.content
        print(name,len(result.content))
        if name.endswith(".glb"):
            path=Path(tmp)/name
            path.write_bytes(result.content)
            model=trimesh.load(path,force="mesh")
            assert len(model.faces)==report["triangles"] and np.isfinite(model.vertices).all()
