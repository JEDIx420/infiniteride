"""Run via tools/model.mjs. Sources in metres, Blender Z-up, local forward +Y."""
import bpy, math, os, json
from mathutils import Vector,Quaternion
from math import cos,sin,pi
root=os.getcwd()
data=json.load(open(os.path.join(root,"build/assembly.json")))
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
scene.render.fps=24
def clear():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
def attach(name,mesh=None):
    ob=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(ob)
    return ob
def geometry(name,verts,faces):
    m=bpy.data.meshes.new(name)
    m.from_pydata(verts,[],faces)
    m.update()
    for poly in m.polygons: poly.use_smooth=True
    return m
def transform(ob,arr):
    x,y,z,qx,qy,qz,qw,sx,sy,sz=arr
    ob.rotation_mode='QUATERNION'
    ob.location=(x,-z,y)
    ob.rotation_quaternion=(qw,qx,-qz,qy)
    ob.scale=(sx,sz,sy)
def triples(seq):
    return [(x,-z,y) for x,y,z in zip(seq[::3],seq[1::3],seq[2::3])]
def export(name,animations=False,apply=False):
    dest=os.path.join(root,'web/model',name+'.glb')
    bpy.ops.export_scene.gltf(filepath=dest,export_format='GLB',export_yup=True,export_extras=True,
        export_apply=apply,export_vertex_color='ACTIVE',export_animations=animations,
        export_animation_mode='NLA_TRACKS',export_force_sampling=False,export_optimize_animation_size=True)
    return dest
clear()
obs=[];materials={}
for n in data['nodes']:
    mesh=None
    if 'tri' in n:
        tri=n['tri']
        mesh=geometry(n['name'],triples(n['pos']),list(zip(tri[::3],tri[1::3],tri[2::3])))
        mesh.normals_split_custom_set_from_vertices(triples(n['normal']))
        if 'uv' in n:
            # Runtime and GLB samplers address the first scanline at V=0.
            atlas=mesh.uv_layers.new(name='Cut')
            uv=n['uv']
            for loop in mesh.loops:
                j=loop.vertex_index*2
                atlas.data[loop.index].uv=(uv[j],1.-uv[j+1])
        color=mesh.color_attributes.new(name='Tint',type='FLOAT_COLOR',domain='POINT')
        rgb=n['rgb']
        for i,c in enumerate(color.data):c.color=(*rgb[i*3:i*3+3],1.)
        key=n['material']
        if key not in materials:
            mat=bpy.data.materials.new(key)
            mat.use_nodes=True
            bsdf=mat.node_tree.nodes.get('Principled BSDF')
            bsdf.inputs['Roughness'].default_value=n['rough']
            bsdf.inputs['Metallic'].default_value=n['metal']
            if key=='Candy crimson':bsdf.inputs['Coat Weight'].default_value=.97
            vc=mat.node_tree.nodes.new('ShaderNodeVertexColor')
            vc.layer_name='Tint'
            mat.node_tree.links.new(vc.outputs[0],bsdf.inputs['Base Color'])
            materials[key]=mat
        mesh.materials.append(materials[key])
    ob=attach(n['name'],mesh)
    ob['part']=n['id']
    ob['defaultVisible']=n['visible']
    if 'parent' in n:ob.parent=obs[n['parent']]
    transform(ob,n['pose'])
    obs.append(ob)
# Independent transforms for riding, performance and laptop clips.
scene.frame_start=1;scene.frame_end=max(map(len,data['clips'].values()))
for name,keys in data['clips'].items():
    for i,ob in enumerate(obs):
        if keys[0][i] is None or all(f[i]==keys[0][i] for f in keys):continue
        for frame,key in enumerate(keys):
            transform(ob,key[i])
            for prop in ['location','rotation_quaternion','scale']:
                ob.keyframe_insert(data_path=prop,frame=frame+1,group=name)
        ad=ob.animation_data
        action=ad.action
        action.name=name+' '+ob.name
        ad.action=None
        track=ad.nla_tracks.new()
        track.name=name
        track.strips.new(name,1,action)
        track.mute=True
        transform(ob,data['nodes'][i]['pose'])
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(root,'build/InfiniteRide.blend'))
tourer=export('tourer',True)
for ob in obs:
    ob.animation_data_clear()
    if ob.type=='MESH':
        mod=ob.modifiers.new('Distant silhouette','DECIMATE')
        mod.ratio=.30 if len(ob.data.polygons)>300 else .62
export('distant',False,True)
# Continuous quilted stretch layer with overlapping weights across the elbow.
clear()
bpy.ops.object.armature_add(enter_editmode=True)
arm=bpy.context.object
arm.name='Elbow rig'
upper=arm.data.edit_bones[0]
upper.name='Upper';upper.head=(0,0,0);upper.tail=(0,0,-.32)
lower=arm.data.edit_bones.new('Lower')
lower.head=upper.tail;lower.tail=(0,0,-.61);lower.parent=upper;lower.use_connect=True
bpy.ops.object.mode_set(mode='OBJECT')
verts=[];faces=[];weights=[]
for j in range(35):
    t=j/34
    length=.019+.57*t
    fold=math.exp(-((length-.319)/.109)**2)
    base=.059-.026*t+.003*sin(pi*t)+.003*fold
    for i in range(24):
        a=2*pi*i/24
        radius=base+.0043*fold*cos(166*length+sin(2*a))+.0012*cos(6*a)
        verts.append((radius*cos(a),radius*1.05*sin(a),-length))
        w=max(0,min(1,(length-.253)/.134))
        weights.append(w*w*(3-2*w))
        if j:
            k=j*24+i;q=j*24+(i+1)%24
            faces.append((k,q,q-24,k-24))
mesh=geometry('Quilted undersleeve',verts,faces)
sleeve=attach('Sleeve',mesh)
for name in ['Upper','Lower']:
    group=sleeve.vertex_groups.new(name=name)
    for i,w in enumerate(weights):group.add([i],w if name=='Lower' else 1-w,'REPLACE')
sleeve.modifiers.new('Skin','ARMATURE').object=arm
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(root,'build/Sleeve.blend'))
export('sleeves')
clear()
bpy.ops.import_scene.gltf(filepath=tourer)
assert len([o for o in scene.objects if o.name.startswith('Socket')])>=18
assert len([o for o in scene.objects if o.type=='MESH'])>=36
