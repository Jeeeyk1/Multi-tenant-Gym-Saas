"""Render one looping muscle-highlight clip from the Z-Anatomy model.

Run through Blender, not plain Python:
    blender -b <Startup.blend> --python render_muscle.py -- \
        --muscles "Acromial part of deltoid muscle" --view 50 --out side_delts.mp4

--muscles  Z-Anatomy object names without the .l/.r suffix, joined with '|'. Both sides are highlighted.
--view     Camera angle in degrees: 0 = front, 90 = the body's left side, 180 = back.
--out      .mp4 renders the clip; .png renders a single still for quick previews.
--hide     Z-Anatomy names (same format as --muscles) to remove because they cover the target.
--frame    Frame for a .png still (default: peak of the first pulse).

render-all.sh runs this once per entry in muscles.json.
"""
import argparse
import math
import sys

import bpy
from mathutils import Vector

parser = argparse.ArgumentParser()
parser.add_argument('--muscles', required=True)
parser.add_argument('--view', type=float, default=0.0)
parser.add_argument('--out', required=True)
parser.add_argument('--hide', default='')
parser.add_argument('--frame', type=int)
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])

FPS, FRAMES = 30, 120          # 4 s loop
SWAY_DEG, PULSES = 30, 3       # camera sways ±30°, muscle pulses 3 times per loop
WIDTH, HEIGHT = 450, 600
FRAME_SHARE = 0.55             # frame height as a share of body height
FADE = 0.16                    # share of the frame that fades into the background at the top
BG = (0.043, 0.071, 0.125)     # dark navy
BODY = (0.62, 0.66, 0.72)
GLOW_BASE = (0.75, 0.02, 0.02)
GLOW = (1.0, 0.08, 0.05)
SIDES = ('l', 'r')

scene = bpy.context.scene


def atlas_meshes(collection_name):
    # Left/right parts end in .l/.r and midline parts (sternum, linea alba) have no suffix.
    # Every other suffix is a label or helper geometry.
    return [o for o in bpy.data.collections[collection_name].all_objects
            if o.type == 'MESH' and ('.' not in o.name or o.name.rsplit('.', 1)[-1] in SIDES)]


def bbox(objs):
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


def principled(name, color, emission=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = 0.55
    if emission:
        bsdf.inputs['Emission Color'].default_value = (*emission, 1)
    return m, bsdf


def area_light(name, energy, loc, rot, size, parent):
    d = bpy.data.lights.new(name, 'AREA')
    d.energy = energy
    d.size = size
    o = bpy.data.objects.new(name, d)
    scene.collection.objects.link(o)
    o.parent = parent
    o.location = loc
    o.rotation_euler = tuple(math.radians(a) for a in rot)


# --- What to show -------------------------------------------------------------------------------
# Fascia sheets wrap the muscles and would hide them; the linea alba fills the gap down the abs.
fascia = set(bpy.data.collections['Fascia'].all_objects)
# The detailed face, skull and teeth look clinical, so the head is left out entirely.
head = set(bpy.data.collections['Head'].all_objects)
# Neck muscles that attach to the jaw stick up like loose strands once the head is gone.
JAW_MUSCLES = ('digastric', 'Mylohyoid', 'Geniohyoid', 'Stylohyoid', 'Stylopharyngeus', 'Platysma')
head |= {o for o in bpy.data.collections['Neck'].all_objects if any(k in o.name for k in JAW_MUSCLES)}

# Muscles that sit on top of the target, such as the lats over the lower back.
covering = {o for name in filter(None, args.hide.split('|')) for o in bpy.data.objects if o.name.rsplit('.', 1)[0] == name}

muscles = [o for o in atlas_meshes('4: Muscular system')
           if (o not in fascia or o.name == 'Linea alba') and o not in head and o not in covering]
bones = [o for o in atlas_meshes('1: Skeletal system') if o not in head]
targets = [bpy.data.objects[f'{name}.{side}'] for name in args.muscles.split('|') for side in SIDES]
shown = muscles + bones

for o in scene.objects:
    o.hide_render = True
for lc in bpy.context.view_layer.layer_collection.children:
    lc.exclude = False
for c in bpy.data.collections:
    c.hide_render = False
for o in shown:
    o.hide_render = False

# Atlas objects link materials per object and per mesh, so override every slot at object level.
body_mat, _ = principled('fit_body', BODY)
glow_mat, glow_bsdf = principled('fit_glow', GLOW_BASE, GLOW)
for o in shown:
    m = glow_mat if o in targets else body_mat
    if not o.material_slots:
        o.data.materials.append(m)
    for slot in o.material_slots:
        slot.link = 'OBJECT'
        slot.material = m

# --- Camera -------------------------------------------------------------------------------------
blo, bhi = bbox(muscles)
tlo, thi = bbox(targets)
body_h = bhi.z - blo.z
frame_h = body_h * FRAME_SHARE
# Centre on the target muscle, but never above the shoulders, where the cut-off neck would show.
shoulders = [o for o in muscles if o.name.startswith('Acromial part of deltoid muscle.')]
top = bbox(shoulders)[1].z + body_h * 0.07
cz = min(max((tlo.z + thi.z) / 2, blo.z + frame_h / 2), top - frame_h / 2)

# The camera sits on a pivot so rotating the pivot orbits the body. The model faces -Y.
pivot = bpy.data.objects.new('fit_pivot', None)
scene.collection.objects.link(pivot)
pivot.location = ((blo.x + bhi.x) / 2, (blo.y + bhi.y) / 2, cz)
cam_data = bpy.data.cameras.new('fit_cam')
cam_data.type = 'ORTHO'
cam_data.ortho_scale = frame_h
cam = bpy.data.objects.new('fit_cam', cam_data)
scene.collection.objects.link(cam)
cam.parent = pivot
cam.location = (0, -body_h * 2, 0)
cam.rotation_euler = (math.radians(90), 0, 0)
scene.camera = cam

# A plane in front of the camera fades the top of the frame into the background, so the neck
# dissolves instead of ending in a hard cut.
bpy.ops.mesh.primitive_plane_add(size=1)
veil = bpy.context.active_object
veil.name = 'fit_veil'
veil.parent = cam
veil.location = (0, 0, -0.5)  # past the camera's near clip; in ortho the distance doesn't change its size
veil.rotation_euler = (0, 0, 0)
veil.scale = (frame_h * WIDTH / HEIGHT * 1.05, frame_h * 1.02, 1)
veil.visible_shadow = False
vm = bpy.data.materials.new('fit_veil')
vm.use_nodes = True
vm.surface_render_method = 'BLENDED'
nt = vm.node_tree
nt.nodes.clear()
coord = nt.nodes.new('ShaderNodeTexCoord')
sep = nt.nodes.new('ShaderNodeSeparateXYZ')
ramp = nt.nodes.new('ShaderNodeMapRange')
ramp.interpolation_type = 'SMOOTHSTEP'
ramp.inputs['From Min'].default_value = 1 - FADE
ramp.inputs['From Max'].default_value = 1 - FADE * 0.25
emit = nt.nodes.new('ShaderNodeEmission')
emit.inputs['Color'].default_value = (*BG, 1)
clear = nt.nodes.new('ShaderNodeBsdfTransparent')
mix = nt.nodes.new('ShaderNodeMixShader')
output = nt.nodes.new('ShaderNodeOutputMaterial')
nt.links.new(coord.outputs['UV'], sep.inputs[0])
nt.links.new(sep.outputs['Y'], ramp.inputs['Value'])
nt.links.new(ramp.outputs['Result'], mix.inputs['Fac'])
nt.links.new(clear.outputs[0], mix.inputs[1])
nt.links.new(emit.outputs[0], mix.inputs[2])
nt.links.new(mix.outputs[0], output.inputs['Surface'])
veil.data.materials.append(vm)

# --- Lighting and background --------------------------------------------------------------------
# Lights ride on the pivot so the lighting stays the same as the camera sways.
area_light('fit_key', 110, (-1.2, -2.0, 1.0), (60, 0, -30), 1.5, pivot)
area_light('fit_rim', 160, (1.5, 1.5, 0.8), (-60, 0, 140), 1.0, pivot)
area_light('fit_fill', 35, (1.5, -2.0, -0.3), (80, 0, 35), 2.0, pivot)

world = scene.world or bpy.data.worlds.new('fit_world')
scene.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (*BG, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0

# --- Animation: sway and pulse are both periodic over FRAMES, so the clip loops seamlessly -------
scene.frame_start, scene.frame_end = 1, FRAMES
for f in range(1, FRAMES + 1):
    t = (f - 1) / FRAMES
    pivot.rotation_euler = (0, 0, math.radians(args.view + SWAY_DEG * math.sin(2 * math.pi * t)))
    pivot.keyframe_insert('rotation_euler', frame=f)
    pulse = 0.5 - 0.5 * math.cos(2 * math.pi * PULSES * t)  # 0 → 1 → 0
    glow_bsdf.inputs['Emission Strength'].default_value = 0.15 + 1.35 * pulse
    glow_bsdf.inputs['Emission Strength'].keyframe_insert('default_value', frame=f)

# --- Render -------------------------------------------------------------------------------------
r = scene.render
r.engine = 'BLENDER_EEVEE'
# The atlas file draws outline strokes, runs a compositor and culls dim lights; undo all three.
r.use_freestyle = False
r.use_compositing = False
scene.compositing_node_group = None
scene.eevee.light_threshold = 0.01
scene.eevee.taa_render_samples = 32
r.fps = FPS
r.resolution_x, r.resolution_y = WIDTH, HEIGHT
r.resolution_percentage = 100
scene.view_settings.view_transform = 'Standard'  # keeps the background colour exact
r.filepath = args.out

if args.out.endswith('.png'):
    scene.frame_set(args.frame or FRAMES // PULSES // 2 + 1)
    r.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)
else:
    r.image_settings.media_type = 'VIDEO'
    r.image_settings.file_format = 'FFMPEG'
    r.ffmpeg.format = 'MPEG4'
    r.ffmpeg.codec = 'H264'
    r.ffmpeg.constant_rate_factor = 'HIGH'
    bpy.ops.render.render(animation=True)
print('RENDERED', args.out)
