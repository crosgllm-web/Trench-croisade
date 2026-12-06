# Outils Blender (en ligne de commande)

Blender 5.3 : `"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b -P <script> -- <arguments>`

- `extraire_images.py video.mp4 dossier 16` : tire 16 images d'une vidéo (par ex. un modèle filmé qui tourne).
- `preparer_modele.py modele.stl sortie.glb apercu.png [ratio] [couleur]` : soude, allège, pose au sol, peint et exporte en GLB, avec un rendu de contrôle.
- `commando_de_la_mort.py sortie.glb prefixe` : figurine sculptée par script (mm, Z vers le haut, regarde +Y), avec 4 rendus (face, trois-quarts, profil, dos).

Les modèles obtenus vont dans `public/modeles/` (non publié) et sont listés dans `public/modeles/index.json`.
