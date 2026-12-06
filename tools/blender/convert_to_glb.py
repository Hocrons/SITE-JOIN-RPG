"""Convert FBX/OBJ/glTF to a VTT-ready GLB with Blender (VTT-044, docs/specs/ASSET_PIPELINE.md).

Usage (Blender 4.x, headless):
    blender -b -P tools/blender/convert_to_glb.py -- INPUT OUTPUT.glb [--dry-run] [--origin-floor] [--scale S]

- Never modifies INPUT; refuses to overwrite OUTPUT or to write next to itself with the same path.
- --dry-run: imports and prints objects/dimensions (meters, Y-up as exported), writes nothing.
- --origin-floor: moves the model so its base sits on the floor (Y=0) centered on X/Z.
- --scale S: multiplies the whole model (e.g. 0.01 for centimeter exports).
- Export: GLB, +Y up, modifiers applied, embedded textures. Object names are kept: name movable parts
  (e.g. "Door", "Drawer") and put each part's origin on its hinge line / closed position before exporting.
Status: written for M4, NOT RUN in CI (Blender is not installed on the dev machine yet).
"""
import os
import sys

import bpy  # type: ignore  # provided by Blender
from mathutils import Vector  # type: ignore


def parse_args(argv):
    args = argv[argv.index("--") + 1:] if "--" in argv else []
    flags = {a for a in args if a.startswith("--") and a != "--scale"}
    scale = 1.0
    if "--scale" in args:
        scale = float(args[args.index("--scale") + 1])
        args = [a for i, a in enumerate(args) if not (a == "--scale" or (i > 0 and args[i - 1] == "--scale"))]
    paths = [a for a in args if not a.startswith("--")]
    if len(paths) != 2:
        sys.exit("Uso: blender -b -P convert_to_glb.py -- ENTRADA SAIDA.glb [--dry-run] [--origin-floor] [--scale S]")
    return os.path.abspath(paths[0]), os.path.abspath(paths[1]), flags, scale


def import_any(path):
    ext = os.path.splitext(path)[1].lower()
    if ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=path)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=path)
    elif ext in (".gltf", ".glb"):
        bpy.ops.import_scene.gltf(filepath=path)
    else:
        sys.exit(f"Formato não suportado: {ext} (use .fbx, .obj, .gltf ou .glb)")


def world_bounds():
    pts = [o.matrix_world @ Vector(c) for o in bpy.context.scene.objects if o.type == "MESH" for c in o.bound_box]
    if not pts:
        sys.exit("Nenhuma malha importada.")
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


def main():
    src, out, flags, scale = parse_args(sys.argv)
    if not os.path.isfile(src):
        sys.exit(f"Entrada não encontrada: {src}")
    if out == src:
        sys.exit("A saída não pode ser o próprio arquivo de entrada.")
    if not out.lower().endswith(".glb"):
        sys.exit("A saída precisa terminar em .glb")
    if os.path.exists(out) and "--dry-run" not in flags:
        sys.exit(f"A saída já existe (nada foi sobrescrito): {out}")

    bpy.ops.wm.read_factory_settings(use_empty=True)
    import_any(src)
    roots = [o for o in bpy.context.scene.objects if o.parent is None]
    if scale != 1.0:
        for o in roots:
            o.scale = o.scale * scale
            o.location = o.location * scale
        bpy.context.view_layer.update()
    if "--origin-floor" in flags:
        lo, hi = world_bounds()
        shift = Vector((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z))  # Blender is Z-up
        for o in roots:
            o.location += shift
        bpy.context.view_layer.update()

    lo, hi = world_bounds()
    size = hi - lo
    # Blender (X, Y, Z-up) → glTF (X, Z-up→Y, -Y→Z): width, height, depth
    print(f"Dimensões (m, L×A×P): {size.x:.3f} × {size.z:.3f} × {size.y:.3f}")
    for o in sorted(bpy.context.scene.objects, key=lambda o: o.name):
        print(f"  {o.type:6} {o.name}  origem=({o.location.x:.3f}, {o.location.z:.3f}, {-o.location.y:.3f})")
    if max(size) > 30:
        print("Aviso: maior lado > 30 m — exportado em centímetros? Tente --scale 0.01")
    if "--dry-run" in flags:
        print("Simulação: nada foi escrito.")
        return
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_apply=True)
    print(f"Gravado: {out}. Valide com: pnpm asset validate <pasta-com-asset.json>")


main()
