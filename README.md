# SYMBIOAERO

## Single-Pass Aerial Intelligence & 3D Reconstruction

Developed by **SRI DESIYAN V** · [GitHub](https://github.com/SriDesiyan)

SYMBIOAERO turns a drone flight into an interactive, photo-textured 3D environment. The Explorer opens a real reconstructed mesh, point cloud, flight path and source frames. Reconstruction Studio accepts MP4/MOV video with optional DJI SRT, CSV, GPX or JSON telemetry. Project History keeps each generated run isolated.

### Features

- Three.js Explorer with orbit, free, chase, drone and top camera modes
- Compare 1 split view and Compare 2 adjustable source overlay
- Real timeline, frame thumbnails, measurements, point clouds, layers and downloads
- CPU stereo reconstruction on Windows and optional cached CUDA neural inference
- GLB, OBJ, PLY, FBX, LAS, GeoTIFF, trajectory and camera-pose outputs

### Architecture

```mermaid
flowchart LR
  Browser[SYMBIOAERO Explorer / Studio] -->|HTTPS JSON + uploads| API[FastAPI engine]
  API --> Worker[Local CPU/CUDA worker]
  Worker --> Assets[Per-project outputs]
  Assets --> Browser
  Browser --> Vercel[Vercel static deployment]
```

### Local Windows run

```powershell
& '.\Start Windows Engine.bat'
```

Open `http://127.0.0.1:8133`. The local engine keeps uploads and generated projects on the machine. A remote engine can be configured with `VITE_API_BASE_URL` for a separately secured FastAPI deployment. Vercel does not run long GPU reconstruction jobs.

### Vercel

Framework preset: Other  
Root directory: repository root  
Install command: `pnpm --dir viewer install --frozen-lockfile`  
Build command: `npm --prefix viewer run build`  
Output directory: `viewer/dist/client`

Set `VITE_APP_NAME=SYMBIOAERO`. Set `VITE_API_BASE_URL` only to an authenticated, upload-limited backend. Leave it empty for the hosted sample Explorer.

### Repository layout

`viewer/` contains the static Explorer and Studio. `mac_server.py` provides the loopback FastAPI engine. `vf2/` contains the heavier reconstruction pipeline. `src/` contains shared ingestion and geometry contracts.

### Limitations

Hosted Vercel mode is static unless a compatible backend is configured. Neural inference requires cached weights and suitable GPU memory. Accuracy values are only shown when genuine evaluation data exists. Local-coordinate results are explicitly labeled when telemetry does not establish metric scale.

See [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md), [`docs/references.md`](docs/references.md) and the retained project license for attribution and license details.
