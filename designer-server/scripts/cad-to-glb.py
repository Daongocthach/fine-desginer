"""Converts a STEP or IGES file to GLB with native OpenCASCADE (cascadio).

Fallback of the server's WebAssembly converter (occt-import-js), whose memory
is capped at 2 GB: large assemblies (100+ MB STEP) come back without geometry.
Run by ModelAssetsService; see CAD_CONVERTER_PYTHON in .env.example.

Usage: cad-to-glb.py <step|iges> <input> <output> <linear tolerance> <angular tolerance>
Exit codes: 0 GLB written, 1 the file could not be converted, 2 cascadio is not installed.
"""

import sys


def main() -> int:
    file_type, source, target, linear, angular = sys.argv[1:6]
    try:
        import cascadio
    except ImportError as error:
        print(f"cascadio is not installed: {error}", file=sys.stderr)
        return 2

    with open(source, "rb") as file:
        data = file.read()
    # Tolerances are in the file's length unit (millimetres for most CAD files); the GLB is in metres.
    glb = cascadio.load(data, file_type=file_type, tol_linear=float(linear), tol_angular=float(angular))
    del data
    if not glb:
        print("The CAD file contains no readable geometry", file=sys.stderr)
        return 1
    with open(target, "wb") as file:
        file.write(glb)
    return 0


if __name__ == "__main__":
    sys.exit(main())
