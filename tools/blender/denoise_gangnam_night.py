"""Denoise the HDR irradiance data, retaining linear PNG16 and its radiance scale."""
import bpy,ctypes,array,json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'public/assets/life'/('myeongdong-street-v3' if '--myeongdong-v3' in sys.argv else 'myeongdong-frontage-v2' if '--myeongdong-v2' in sys.argv else 'gangnam-signatures-v8' if '--signatures-v8' in sys.argv else 'gangnam-architecture-v7' if '--architecture-v7' in sys.argv else 'gangnam-facade-v5' if '--facade-v5' in sys.argv else 'gangnam-night-v3');meta=json.loads((OUT/'bake.json').read_text());scale=meta['scale']
image=bpy.data.images.load(str(OUT/'irradiance.png'));image.colorspace_settings.name='Non-Color';pixels=array.array('f',[0.0])*(image.size[0]*image.size[1]*4);image.pixels.foreach_get(pixels)
for i in range(0,len(pixels),4):
 for k in range(3):pixels[i+k]*=scale
buf=(ctypes.c_float*len(pixels)).from_buffer(pixels);lib=ctypes.CDLL('/Applications/Blender.app/Contents/Resources/lib/libOpenImageDenoise.dylib')
lib.oidnNewDevice.argtypes=[ctypes.c_int];lib.oidnNewDevice.restype=ctypes.c_void_p;lib.oidnCommitDevice.argtypes=[ctypes.c_void_p];lib.oidnNewFilter.argtypes=[ctypes.c_void_p,ctypes.c_char_p];lib.oidnNewFilter.restype=ctypes.c_void_p
lib.oidnSetSharedFilterImage.argtypes=[ctypes.c_void_p,ctypes.c_char_p,ctypes.c_void_p,ctypes.c_int,ctypes.c_size_t,ctypes.c_size_t,ctypes.c_size_t,ctypes.c_size_t,ctypes.c_size_t]
lib.oidnSetFilterBool.argtypes=[ctypes.c_void_p,ctypes.c_char_p,ctypes.c_bool];lib.oidnCommitFilter.argtypes=[ctypes.c_void_p];lib.oidnExecuteFilter.argtypes=[ctypes.c_void_p];lib.oidnReleaseFilter.argtypes=[ctypes.c_void_p];lib.oidnReleaseDevice.argtypes=[ctypes.c_void_p]
device=lib.oidnNewDevice(1);lib.oidnCommitDevice(device);f=lib.oidnNewFilter(device,b'RT')
for name in [b'color',b'output']:lib.oidnSetSharedFilterImage(f,name,ctypes.cast(buf,ctypes.c_void_p),3,image.size[0],image.size[1],0,16,image.size[0]*16)
lib.oidnSetFilterBool(f,b'hdr',True);lib.oidnCommitFilter(f);lib.oidnExecuteFilter(f);lib.oidnReleaseFilter(f);lib.oidnReleaseDevice(device)
for i in range(0,len(pixels),4):
 for k in range(3):pixels[i+k]=max(0,min(1,pixels[i+k]/scale))
 pixels[i+3]=1
clean=bpy.data.images.new('Denoised night irradiance',width=image.size[0],height=image.size[1],alpha=True,float_buffer=True);clean.colorspace_settings.name='Non-Color';clean.pixels.foreach_set(pixels)
s=bpy.context.scene;s.view_settings.view_transform='Raw';s.view_settings.exposure=0;s.view_settings.gamma=1;s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGB';s.render.image_settings.color_depth='16';clean.save_render(str(OUT/'irradiance-clean.png'),scene=s)
meta['denoiser']='OpenImageDenoise RT HDR, linear PNG16';(OUT/'bake.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2));print('DENOISE_READY',flush=True)
