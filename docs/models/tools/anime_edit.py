import bpy,sys,os,math
import numpy as np
SRC=sys.argv[-2];OUT=sys.argv[-1]
bpy.ops.wm.open_mainfile(filepath=SRC)
# ---- hair: deep black with a faint cool sheen, keeping the painted strands
img=bpy.data.images['Hair.png'] if 'Hair.png' in bpy.data.images else [i for i in bpy.data.images if 'Hair' in i.name][0]
w,h=img.size;px=np.array(img.pixels[:],dtype=np.float32).reshape(h,w,4)
lum=px[...,:3]@np.array([.299,.587,.114],np.float32)
k=np.clip(lum/ max(lum.max(),1e-4),0,1)
px[...,0]=.018+.10*k**1.5;px[...,1]=.018+.10*k**1.5;px[...,2]=.026+.13*k**1.5
new=bpy.data.images.new('Hair_black',w,h,alpha=True);new.pixels[:]=px.ravel();new.filepath_raw=OUT+'/Hair_black.png';new.file_format='PNG';new.save()
for m in bpy.data.materials:
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type=='TEX_IMAGE' and n.image==img:n.image=new
# ---- black pants
pm=bpy.data.materials.new('Pants');pm.use_nodes=True;b=pm.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(.012,.012,.016,1);b.inputs['Roughness'].default_value=.85
legs=bpy.data.objects['Legs']
print('dims',[round(x,3) for x in legs.dimensions],'char',[round(x,3) for x in bpy.data.objects['Head'].location])
pants=legs.copy();pants.data=legs.data.copy();pants.name='Pants';bpy.context.collection.objects.link(pants)
pants.data.materials.clear();pants.data.materials.append(pm)
d=pants.modifiers.new('inflate','DISPLACE');d.strength=max(legs.dimensions)*.012;d.mid_level=0
bpy.context.view_layer.objects.active=pants
while pants.modifiers[0].name!='inflate':bpy.ops.object.modifier_move_up(modifier='inflate')
for name in ('Shorts',):
    o=bpy.data.objects[name];o.data.materials.clear();o.data.materials.append(pm)
bpy.ops.wm.save_as_mainfile(filepath=OUT+'/little_me_edit.blend')
print('saved')
