import bpy, bmesh, math, os, random
from mathutils import Vector
random.seed(4)
OUT=os.path.dirname(os.path.abspath(__file__))+'/out'
os.makedirs(OUT,exist_ok=True)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

MATS={}
def mat(name,hexcol):
    if name in MATS:return MATS[name]
    m=bpy.data.materials.new(name);m.use_nodes=True
    c=tuple(int(hexcol[i:i+2],16)/255 for i in (1,3,5))
    c=tuple((x/12.92) if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c)
    b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=1
    MATS[name]=m;return m

def finish(o,m,bevel=0.0,seg=2,sub=0,smooth=False,parent=None):
    o.data.materials.append(m)
    if bevel>0:
        bm=o.modifiers.new('bev','BEVEL');bm.width=bevel;bm.segments=seg;bm.limit_method='ANGLE'
    if sub>0:
        s=o.modifiers.new('sub','SUBSURF');s.levels=sub;s.render_levels=sub
    if smooth:
        bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.shade_smooth();o.select_set(False)
    if parent:
        bpy.context.view_layer.update();o.parent=parent;o.matrix_parent_inverse=parent.matrix_world.inverted()
    return o

def box(name,size,loc,m,bevel=.02,parent=None,rot=(0,0,0),sub=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc,rotation=rot);o=bpy.context.object;o.name=name;o.scale=size
    bpy.ops.object.transform_apply(scale=True)
    return finish(o,m,bevel,2,sub,False,parent)

def cyl(name,r,depth,loc,m,verts=16,bevel=.01,parent=None,rot=(0,0,0),r2=None,smooth=True):
    if r2 is None:bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=depth,vertices=verts,location=loc,rotation=rot)
    else:bpy.ops.mesh.primitive_cone_add(radius1=r,radius2=r2,depth=depth,vertices=verts,location=loc,rotation=rot)
    o=bpy.context.object;o.name=name
    return finish(o,m,bevel,2,0,smooth,parent)

def sph(name,r,loc,m,scale=(1,1,1),parent=None,seg=24):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r,segments=seg,ring_count=seg//2,location=loc);o=bpy.context.object;o.name=name;o.scale=scale
    bpy.ops.object.transform_apply(scale=True)
    return finish(o,m,0,0,0,True,parent)

def empty(name,loc,parent=None):
    bpy.ops.object.empty_add(location=loc);e=bpy.context.object;e.name=name
    if parent:
        bpy.context.view_layer.update();e.parent=parent;e.matrix_parent_inverse=parent.matrix_world.inverted()
    return e

def export(name):
    for o in bpy.data.objects:o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb',export_format='GLB',use_selection=True,export_apply=True,export_yup=True)

# ---------------------------------------------------------------- little me
def character():
    reset();MATS.clear()
    SK=mat('skin','#c68a62');HR=mat('hair','#1d1a22');JK=mat('jacket','#3f6fb8');TR=mat('trim','#f2efe6');PN=mat('pants','#2b3236');SH=mat('shoe','#f2efe6');SO=mat('sole','#3f6fb8');BG=mat('bag','#7d5a3c');EY=mat('eye','#1d1a22');MO=mat('mouth','#8a4a3a')
    root=empty('char',(0,0,0))
    # legs (pivot at hip) -- Blender Z up; exporter converts to Y up
    for side,x in (('L',-.085),('R',.085)):
        hip=empty('leg_'+side,(x,0,.42),root)
        cyl('thigh_'+side,.055,.38,(x,0,.23),PN,12,.01,hip)
        sh=box('shoe_'+side,(.13,.22,.1),(x,.035,.05),SH,.035,hip,sub=1)
        box('sole_'+side,(.135,.225,.03),(x,.035,.015),SO,.012,hip)
    # body: rounded jacket
    body=empty('body',(0,0,.42),root)
    bpy.ops.mesh.primitive_cylinder_add(radius=.19,depth=.46,vertices=16,location=(0,0,.65));j=bpy.context.object;j.name='jacket';j.scale=(1,.72,1);bpy.ops.object.transform_apply(scale=True)
    finish(j,JK,.04,3,0,True,body)
    box('stripe',(.38,.29,.035),(0,0,.82),TR,.015,body)
    bpy.ops.mesh.primitive_torus_add(major_radius=.13,minor_radius=.035,location=(0,.0,.89));c=bpy.context.object;c.name='collar';c.scale=(1,.8,1);finish(c,TR,0,0,0,True,body)
    box('bag',(.24,.1,.27),(0,-.17,.62),BG,.03,body,sub=1)
    bpy.ops.mesh.primitive_cylinder_add(radius=.018,depth=.5,location=(.06,.02,.68),rotation=(0,.55,0));s=bpy.context.object;s.name='strap';finish(s,BG,0,0,0,True,body)
    for side,x,sg in (('L',-.23,-1),('R',.23,1)):
        sh=empty('arm_'+side,(x,0,.84),body)
        cyl('sleeve_'+side,.055,.34,(x+sg*.01,0,.68),JK,12,.02,sh,r2=.05)
        box('cuff_'+side,(.11,.11,.04),(x+sg*.01,0,.52),TR,.015,sh)
        sph('hand_'+side,.05,(x+sg*.01,0,.47),SK,parent=sh,seg=12)
    # head
    head=empty('head',(0,0,1.15),body)
    sph('face',.25,(0,0,1.15),SK,(1,.95,1),head)
    sph('hair_cap',.27,(0,-.03,1.21),HR,(1.02,1,.86),head)
    for i in range(8):
        a=i/8*math.tau
        bpy.ops.mesh.primitive_cone_add(radius1=.08,radius2=.0,depth=.24,vertices=6,location=(math.sin(a)*.17,math.cos(a)*.12-.05,1.38+math.cos(a)*.02),rotation=(-math.cos(a)*.9,math.sin(a)*.9,0))
        finish(bpy.context.object,HR,.0,0,0,True,head)
    for i in range(-2,3):
        bpy.ops.mesh.primitive_cone_add(radius1=.065,radius2=0,depth=.17,vertices=5,location=(i*.07,.21,1.27),rotation=(math.pi*.92,0,i*.15))
        finish(bpy.context.object,HR,0,0,0,True,head)
    for x in (-.085,.085):
        sph('eye',.04,(x,.225,1.12),EY,(1,.5,1.7),head,12)
        sph('shine',.012,(x+.012,.245,1.15),TR,(1,1,1),head,8)
    box('mouth',(.06,.01,.012),(0,.235,1.0),MO,.004,head)
    export('little_me')

# ---------------------------------------------------------------- pol shop-house
def house(name,col,floors=3,shop=True,seed=1):
    reset();MATS.clear();random.seed(seed)
    W,D,F=1.0,.9,.6
    C=mat('wall',col);DK=mat('trim','#8f958a');LT=mat('ledge','#e9e4d4');WD=mat('wood','#7d5a3c');WN=mat('window','#26323a');GL=mat('glow','#ffc66e')
    MT=mat('metal','#8d969a');TK=mat('tank','#2b2f33');AC=mat('ac','#e7e7e0');PL=mat('plant','#4f9a55');PT=mat('pot','#b0705a');AW=mat('awning','#4f9c95');SG=mat('signboard','#e9e4d4')
    root=empty(name,(0,0,0))
    box('ground',(W,D,F),(0,0,F/2),C,.025,root)
    if shop:
        box('shutter',(W*.8,.03,F*.68),(0,D/2+.01,F*.34),MT,.006,root)
        for i in range(1,7):box('rib',(W*.8,.035,.012),(0,D/2+.02,i*.06),DK,.003,root)
        box('signboard',(W*.92,.05,.2),(0,D/2+.04,F*.78),SG,.015,root)
        bpy.ops.mesh.primitive_cube_add(size=1,location=(0,D/2+.17,F*.66));a=bpy.context.object;a.scale=(W*.95,.34,.03);a.rotation_euler=(-.3,0,0);bpy.ops.object.transform_apply(scale=True);finish(a,AW,.01,2,0,False,root)
    else:
        box('door',(.24,.04,.44),(0,D/2+.01,.22),WD,.01,root)
    for f in range(1,floors):
        z=f*F;ov=.05 if f==1 else 0
        box('floor%d'%f,(W+ov*2,D+ov,F),(0,ov/2,z+F/2),C,.025,root)
        box('band%d'%f,(W+ov*2+.03,D+ov+.03,.045),(0,ov/2,z),DK,.012,root)
        for i,x in enumerate((-W*.25,W*.25)):
            lit=random.random()<.5
            box('frame',(.26,.04,.32),(x,D/2+ov+.005,z+.3),LT,.01,root)
            box('win',(.2,.04,.26),(x,D/2+ov+.02,z+.3),GL if lit else WN,.004,root)
            box('chajja',(.3,.1,.03),(x,D/2+ov+.06,z+.48),LT,.008,root)
        if random.random()<.7:
            box('balcony',(W*.9,.22,.035),(0,D/2+ov+.11,z+.02),WD,.01,root)
            box('rail',(W*.9,.025,.025),(0,D/2+ov+.21,z+.16),WD,.006,root)
            for k in range(-4,5):cyl('baluster',.01,.13,(k*W*.1,D/2+ov+.21,z+.09),WD,6,0,root)
            if random.random()<.6:
                cyl('pot',.05,.08,(W*.32,D/2+ov+.12,z+.08),PT,10,.005,root,r2=.04)
                for k in range(5):
                    bpy.ops.mesh.primitive_cone_add(radius1=.03,radius2=0,depth=.16,vertices=4,location=(W*.32+math.cos(k)*.02,D/2+ov+.12+math.sin(k)*.02,z+.18),rotation=(math.cos(k*1.3)*.4,math.sin(k*1.3)*.4,0))
                    finish(bpy.context.object,PL,0,0,0,False,root)
        if random.random()<.6:
            box('ac',(.2,.12,.15),(W/2-.14,D/2+ov+.06,z+.12),AC,.015,root)
            cyl('fan',.04,.02,(W/2-.18,D/2+ov+.13,z+.12),TK,12,0,root,rot=(math.pi/2,0,0))
    top=floors*F
    box('roof',(W+.06,D+.06,.06),(0,0,top+.03),LT,.012,root)
    for y in (-(D+.06)/2,(D+.06)/2):box('parapet',(W+.06,.035,.12),(0,y,top+.12),LT,.01,root)
    cyl('tank',.1,.22,(W*.28,-D*.2,top+.17),TK,16,.02,root)
    cyl('tank_lid',.06,.03,(W*.28,-D*.2,top+.295),TK,12,.01,root)
    ant=empty('antenna',(-W*.3,-D*.1,top),root)
    cyl('mast',.01,.6,(-W*.3,-D*.1,top+.3),MT,6,0,ant)
    for i in range(3):box('tine',(.34-i*.08,.012,.012),(-W*.3,-D*.1,top+.36+i*.08),MT,.002,ant)
    cyl('drain',.018,top,(W/2+.01,D/2-.08,top/2),DK,8,0,root)
    export(name)

# ---------------------------------------------------------------- chai tapri
def tapri():
    reset();MATS.clear()
    RD=mat('cart','#c4564a');TP=mat('top','#e9e4d4');WD=mat('wood','#7d5a3c');YL=mat('roof','#dcaa3e');ST=mat('steel','#b9bec7');CL=mat('clay','#b0705a');TY=mat('tyre','#1a1a1a');GL=mat('bulb','#ffe2a6')
    root=empty('tapri',(0,0,0))
    box('cart',(.85,.42,.48),(0,0,.32),RD,.03,root)
    box('counter',(.95,.52,.04),(0,0,.56),TP,.012,root)
    for x in (-.38,.38):
        cyl('post',.018,.62,(x,-.2,.87),WD,8,.004,root)
        cyl('wheel',.11,.05,(x,.27,.12),TY,16,.01,root,rot=(math.pi/2,0,0))
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,-.02,1.2));r=bpy.context.object;r.scale=(1.05,.62,.04);r.rotation_euler=(.12,0,0);bpy.ops.object.transform_apply(scale=True);finish(r,YL,.012,2,0,False,root)
    sph('kettle',.09,(-.2,0,.68),ST,(1,1,.85),root,16)
    cyl('spout',.015,.12,(-.1,0,.7),ST,8,0,root,rot=(0,1.1,0))
    for i in range(5):cyl('cup',.03,.07,(.05+i*.075,.12,.615),CL,10,.004,root,r2=.022)
    for i in range(7):sph('bulb',.022,(-.45+i*.15,.27,1.14-math.sin(i/6*math.pi)*.05),GL,(1,1,1),root,8)
    for x in (-.62,.64):
        box('bench',(.34,.18,.035),(x,.45,.21),WD,.008,root)
        for dx in (-.12,.12):box('leg',(.03,.03,.2),(x+dx,.45,.1),WD,.004,root)
    export('tapri')

character()
house('house_a','#a9cdb8',3,True,1)
house('house_b','#d99a92',2,False,2)
house('house_c','#e7e1cf',3,False,3)
house('house_d','#dcaa3e',2,True,4)
tapri()
print('OK',os.listdir(OUT))
