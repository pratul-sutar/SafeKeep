export const INDEXER_SCRIPT_FILENAME = 'index_wedding.py';

export const INDEXER_PYTHON_SCRIPT = `#!/usr/bin/env python3
"""
Keepsake Wedding Photo Indexer
------------------------------
Runs once on your laptop to generate:
  1. index.json   (events, photos/videos, Drive IDs, and who appears where)
  2. people.bin   (face signatures for each grouped person in Keepsake's binary format)
  3. clusters.json (review file so you can rename person_001 -> real names)

Requirements:
  pip install insightface onnxruntime opencv-python numpy scikit-learn pillow

Usage:
  1. Put your downloaded wedding photos into event folders (e.g. Haldi/, Mehendi/, Sangeet/, Wedding/, Reception/).
  2. Run:
       python index_wedding.py --input ./wedding_photos --output ./drive_export
  3. Upload index.json and people.bin to the ROOT of your shared Google Drive folder.
  4. (Optional) Fill in Drive file IDs inside index.json or match by filename after upload.
"""

import argparse
import json
import struct
from datetime import datetime, timezone
from pathlib import Path
import cv2
import numpy as np
from insightface.app import FaceAnalysis
from sklearn.cluster import DBSCAN

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}


def write_people_bin(out_path: Path, model_name: str, people_meta: list, centroids: list):
    header = {
        "model": model_name,
        "dimension": int(len(centroids[0])) if centroids else 512,
        "people": [{"id": p["id"], "name": p["name"]} for p in people_meta],
    }
    header_bytes = json.dumps(header).encode("utf-8")
    with open(out_path, "wb") as f:
        f.write(struct.pack("<I", len(header_bytes)))
        f.write(header_bytes)
        for vec in centroids:
            arr = np.asarray(vec, dtype=np.float32)
            norm = np.linalg.norm(arr)
            if norm > 0:
                arr = arr / norm
            f.write(arr.tobytes())


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, help="Folder containing event subfolders (Haldi, Mehendi, ...)")
    parser.add_argument("--output", default="./drive_export", help="Output folder for index.json and people.bin")
    parser.add_argument("--title", default="Our Wedding Album")
    parser.add_argument("--eps", type=float, default=0.45, help="Clustering distance threshold (lower = stricter)")
    parser.add_argument("--min-samples", type=int, default=2, help="Min photos to form a named person group")
    args = parser.parse_args()

    in_dir = Path(args.input)
    out_dir = Path(args.output)
    out_dir.mkdir(parents=True, exist_ok=True)

    app = FaceAnalysis(name="buffalo_l", providers=["CPUExecutionProvider"])
    app.prepare(ctx_id=0, det_size=(640, 640))

    items = []
    events = set()
    embeddings = []
    emb_item_indices = []

    image_paths = [
        p for p in sorted(in_dir.rglob("*"))
        if p.is_file() and p.suffix.lower() in IMAGE_EXTS
    ]
    print(f"Scanning {len(image_paths)} photos...")

    for idx, path in enumerate(image_paths, start=1):
        rel = path.relative_to(in_dir)
        event_name = rel.parts[0] if len(rel.parts) > 1 else "Wedding"
        events.add(event_name)

        img = cv2.imread(str(path))
        if img is None:
            continue
        h, w = img.shape[:2]

        item = {
            "id": f"m_{idx:05d}",
            "name": path.name,
            "type": "photo",
            "event": event_name,
            "driveId": "",  # Populate with the Google Drive file ID after uploading
            "width": int(w),
            "height": int(h),
            "people": [],
        }
        item_pos = len(items)
        items.append(item)

        faces = app.get(img)
        for face in faces:
            emb = face.normed_embedding
            if emb is not None:
                embeddings.append(emb.astype(np.float32))
                emb_item_indices.append(item_pos)

        if idx % 25 == 0 or idx == len(image_paths):
            print(f"  Processed {idx}/{len(image_paths)} photos ({len(embeddings)} faces)")

    people = []
    centroids = []

    if embeddings:
        mat = np.vstack(embeddings)
        clustering = DBSCAN(eps=args.eps, min_samples=args.min_samples, metric="cosine").fit(mat)
        labels = clustering.labels_
        unique_labels = sorted([lbl for lbl in set(labels) if lbl != -1])

        for p_num, lbl in enumerate(unique_labels, start=1):
            pid = f"person_{p_num:03d}"
            mask = labels == lbl
            group_embs = mat[mask]
            centroid = np.mean(group_embs, axis=0)

            member_indices = {emb_item_indices[i] for i, keep in enumerate(mask) if keep}
            for mi in member_indices:
                if pid not in items[mi]["people"]:
                    items[mi]["people"].append(pid)

            people.append({
                "id": pid,
                "name": f"Person {p_num:03d}",
                "count": len(member_indices),
            })
            centroids.append(centroid)

    index_payload = {
        "version": 1,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "title": args.title,
        "events": sorted(events),
        "people": people,
        "items": items,
    }

    with open(out_dir / "index.json", "w", encoding="utf-8") as f:
        json.dump(index_payload, f, indent=2)

    if centroids:
        write_people_bin(out_dir / "people.bin", "insightface-buffalo_l", people, centroids)

    print(f"Done! Wrote {len(items)} photos and {len(people)} people groups to {out_dir}")
    print("Next: edit people[].name in index.json, fill in driveId values, and upload both files to Google Drive.")


if __name__ == "__main__":
    main()
`;

export function downloadIndexerScript(): void {
  const blob = new Blob([INDEXER_PYTHON_SCRIPT], { type: 'text/x-python;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = INDEXER_SCRIPT_FILENAME;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
