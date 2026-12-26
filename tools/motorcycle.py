# Adapt Yamaha R1M by shindedhirendra780 under CC BY 4.0.
import bpy, sys, numpy as np, os, math
from mathutils import Vector, Matrix
from pathlib import Path
root=Path.cwd()
args=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(root/'build/bikes/r1.glb'))
scene=bpy.context.scene
def report():
    infos=[]
    for i,o in enumerate(scene.objects):
        if o.type!='MESH':continue
        points=np.array([tuple(o.matrix_world@Vector(p)) for p in o.bound_box])
        flags=[o.vertex_groups[g.group].name+':'+str(round(g.weight*100)) for g in o.data.vertices[0].groups if g.weight>.01]
        mat=o.data.materials[0].name if o.data.materials else 'raw'
        infos.append(f"{i} {o.name} {o.data.polygons.__len__()} {mat} "+' '.join(flags)+' '+' '.join('%.3f:%.3f'%(a,b) for a,b in zip(points.min(0),points.max(0))))
    (root/'build/bikes/parts.txt').write_text('\n'.join(infos))
report()

if 'info' in args:sys.exit(0)

import bmesh
from mathutils.bvhtree import BVHTree
# Assign each original component a physical surface and live suspension pivot.
# Object numbers refer to the Blender import of the linked Objaverse GLB.
parts={}
def select(name,ids):
    for i in ids:parts[i]=name
select('chrome',[7,10,51,81,91,92,100,118,161,162,163])
select('gold',[9,15,85,141])
select('rim',[23,31,33,35,37,39,63,71,73,75,77,79])
select('rubber',[25,26,27,28,29,65,66,67,68,69])
select('leather',[96,19])
select('paint',[21,46,61,120,122,123,124])
select('smoke',[47])
select('head',[48,54])
select('light',[57,59,150])
select('amber',[99,101])
select('lens',[50,52,58])
select('copper',[18,87,94,115,116,145])
select('carbon',[49,98,103,111,113,143,144,147,156])
select('screen',[148])
select('steel',[83,89,130,131,132,133,134,135,137,139,152,157,159])
select('satin',[11,13,17,56,105,107,109,117,128,154])
select('alloy',[165,166])
def joint(i):
    if i in [7,23] or 25<=i<=39:return 'frontWheel'
    if i in [63,81,91,92] or 65<=i<=79:return 'rearWheel'
    if i in [9,10,11,13,15,17,18,19,21,105]:return 'fork'
    if 130<=i<=135 or i in [139,141]:return 'rear'
    return 'frame'
buckets={}
objs=list(scene.objects)
bpy.ops.object.select_all(action='DESELECT')
for o in objs:
    if o.type!='MESH' or not o.name.startswith('Object_'):continue
    i=int(o.name.split('_')[1])
    if i not in parts:continue
    mount=joint(i)
    # Source +X points forward. Convert to Blender +Y with the two hub
    # centres at +-0.6825 and the lowest tread just touching z=0.
    sy=1.365/1.971
    scale=.716
    dz=.568
    if mount=='frontWheel':scale=.293/.410;dz=.293+.387*scale
    if mount=='rearWheel':scale=.306/.424;dz=.306+.364*scale
    if i in (17,18,19):dz+=.079
    mat=Matrix(((0,-.69,0,0),(sy,0,0,-.0205*sy),(0,0,scale,dz),(0,0,0,1)))
    mesh=o.data.copy()
    mesh.transform(mat@o.matrix_world)
    mesh.materials.clear()
    for layer in list(mesh.uv_layers):mesh.uv_layers.remove(layer)
    item=bpy.data.objects.new('source'+str(i),mesh)
    scene.collection.objects.link(item)
    bm=bmesh.new();bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=.000032)
    bmesh.ops.dissolve_limit(bm,angle_limit=math.radians(1.25),verts=bm.verts[:],edges=bm.edges[:],delimit=set())
    bm.to_mesh(mesh);bm.free()
    n=sum(len(poly.vertices)-2 for poly in mesh.polygons)
    high={46:11000,61:4800,96:2800,122:2600,123:2600,87:4800,115:4900,116:2300,156:4900,143:4700,135:1600}
    cap=high.get(i,2600 if parts[i]=='rubber' else 800 if 130<=i<=134 or i in [161,162,163,31,33,35,37,39,71,73,75,77,79] else 2100)
    if n>cap:
        mod=item.modifiers.new('Silhouette','DECIMATE')
        mod.ratio=cap/n
        mod.use_collapse_triangulate=True
        bpy.context.view_layer.objects.active=item
        bpy.ops.object.modifier_apply(modifier=mod.name)
    buckets.setdefault(mount+'__'+parts[i],[]).append(item)
joined=[]
for name,items in buckets.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in items:o.select_set(True)
    ob=items[0]
    bpy.context.view_layer.objects.active=ob
    if len(items)>1:bpy.ops.object.join()
    ob.name=name;mesh=ob.data
    if mesh.has_custom_normals:bpy.ops.mesh.customdata_custom_splitnormals_clear()
    for poly in mesh.polygons:poly.use_smooth=True
    mesh.set_sharp_from_angle(angle=math.radians(40))
    mesh.update()
    joined.append(ob)
# Bake short-range ambient visibility into the vertex colour. Sampling here
# keeps fork recesses, drilled discs and cooling fins legible on phones.
bpy.ops.object.select_all(action='DESELECT')
pts=[];tris=[]
for ob in joined:
    g=ob.data;g.calc_loop_triangles()
    base=len(pts)
    pts.extend(v.co.copy() for v in g.vertices)
    tris.extend(tuple(base+i for i in t.vertices) for t in g.loop_triangles)
tree=BVHTree.FromPolygons(pts,tris,all_triangles=True)
dirs=[Vector((math.cos(i*2.4)*math.sqrt(1-h*h),math.sin(i*2.4)*math.sqrt(1-h*h),h)) for i in range(28) for h in [1-(i+.5)/14]]
for ob in joined:
    mesh=ob.data;ob.select_set(True)
    col=mesh.color_attributes.new(name='Occlusion',type='FLOAT_COLOR',domain='POINT')
    for i,v in enumerate(mesh.vertices):
        normal=v.normal;co=v.co+normal*.0006
        shade=0
        if not ob.name.endswith(('lens','smoke','light','head')):
            for u in dirs:
                w=u.dot(normal)
                if w<.04:continue
                dist=tree.ray_cast(co,u,.115)[3]
                if dist is not None:shade+=w*(1-dist/.115)
        k=max(.22,1-.104*shade)
        col.data[i].color=(k,k,k,1)
    mesh.color_attributes.active_color=col
print('Adapted bike',len(pts),'verts',len(tris),'triangles',len(joined),'draws')
bpy.ops.export_scene.gltf(filepath=str(root/'web/model/pass.glb'),export_format='GLB',
    use_selection=True,export_materials='NONE',export_vertex_color='ACTIVE',export_texcoords=False,
    export_animations=False,export_skins=False,export_yup=True)
