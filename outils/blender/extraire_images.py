# blender -b -P bl_frames.py -- video.mp4 out_dir count
import bpy, sys, os
a = sys.argv[sys.argv.index('--') + 1:]
src, out, n = a[0], a[1], int(a[2])
os.makedirs(out, exist_ok=True)
sc = bpy.context.scene
sc.sequence_editor_create()
seqs = sc.sequence_editor.strips if hasattr(sc.sequence_editor, 'strips') else sc.sequence_editor.sequences
st = seqs.new_movie('v', src, 1, 1)
total = st.frame_final_duration
clip = bpy.data.movieclips.load(src)
w, h = clip.size
sc.render.resolution_x, sc.render.resolution_y = w, h
sc.render.resolution_percentage = 100 if max(w, h) <= 1100 else int(100 * 1100 / max(w, h))
sc.render.fps = int(round(clip.fps)) if clip.fps else 30
sc.render.image_settings.file_format = 'PNG'
sc.frame_start, sc.frame_end = 1, total
print('RESULT frames', total, 'size', w, h, 'fps', clip.fps)
for i in range(n):
    f = 1 + int(i * (total - 1) / max(n - 1, 1))
    sc.frame_set(f)
    sc.render.filepath = os.path.join(out, f'f{i:02d}.png')
    bpy.ops.render.render(write_still=True)
