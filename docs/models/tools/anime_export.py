import bpy,sys,os
SRC=sys.argv[-3];EDIT=sys.argv[-2];OUT=sys.argv[-1]
bpy.ops.wm.open_mainfile(filepath=EDIT)
# fix image paths to the original folder and pack them
base=os.path.dirname(SRC)
for im in bpy.data.images:
    if im.name=='Hair_black':im.filepath=OUT+'/Hair_black.png'
    elif im.source=='FILE':
        fn=os.path.basename(im.filepath.replace('//',''));p=os.path.join(base,fn)
        if os.path.exists(p):im.filepath=p
    try:im.reload()
    except Exception as e:print('reload fail',im.name,e)
print('images',[(i.name,i.size[:]) for i in bpy.data.images])
arm=bpy.data.objects['metarig'];print('bones',[b.name for b in arm.data.bones][:80])
print('mods',{o.name:[m.type for m in o.modifiers] for o in bpy.data.objects if o.type=='MESH'})
p=bpy.data.objects['Pants'];bpy.context.view_layer.objects.active=p;p.select_set(True)
bpy.ops.object.modifier_apply(modifier='inflate')
# web-friendly texture sizes
for im in bpy.data.images:
    if im.size[0]>2048:im.scale(2048,2048)
bpy.ops.export_scene.gltf(filepath=OUT+'/anime_boy.glb',export_format='GLB',export_apply=False,export_yup=True,export_animations=False,export_image_format='AUTO')
print('exported',os.path.getsize(OUT+'/anime_boy.glb'))
