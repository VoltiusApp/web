# Isolation de l'environnement de capture (video ER)

Note pour Killian. Rien de ce qui est decrit ici n'a ete lance : ce sont des brouillons. Rien ne tourne avant ton accord.

## Ce qui est isole, et comment

- **Une distribution WSL Debian jetable**, importee depuis une archive rootfs (`wsl --import`). Elle vit dans son propre dossier et n'a aucun lien avec tes autres distributions.
- **Pas de disques Windows** : `/etc/wsl.conf` contient `[automount] enabled=false`, donc `/mnt/c` n'existe pas dans la distribution.
- **Pas d'interop** : `[interop] enabled=false` et `appendWindowsPath=false`. La distribution ne peut lancer aucun programme Windows ni voir son PATH.
- **Aucun compte** : aucune connexion a Voltius Cloud, aucun identifiant, aucun coffre synchronise. L'application demarre avec un profil vide.
- **Base PostgreSQL fictive** : 24 tables d'une boutique en ligne, creee par `seed.sql` (adresses en `example.test`, aucun vrai nom). Elle est locale a la distribution.
- **Application** : le paquet Voltius `.deb` ARM64, installe avec `dpkg`/`apt` dans la distribution uniquement.
- **Affichage** : Xvfb en 3200x1800 avec echelle 2 (rendu net en 1600x900 logique), sans ecran reel.
- **Enregistrement** : `ffmpeg` en `x11grab` sans pointeur (`-draw_mouse 0`).
- **Souris** : pilotee par `xdotool`, donc sans toucher a ta souris.

## Ce qui n'est PAS touche

- L'application Voltius Windows (elle n'est ni arretee ni lue).
- Tes vrais coffres, tes vrais hotes SSH, tes identifiants et cles.
- Les fichiers de ton PC (aucun disque monte).

## Ce que tu dois approuver avant que quoi que ce soit ne tourne

1. Le telechargement de l'archive rootfs Debian ARM64 (je te donnerai nom du fichier, source et taille).
2. Le telechargement du `.deb` Voltius ARM64 (meme chose : nom, source, taille).
3. Le lancement du script `setup.sh`, puis celui de l'application.

Je ne telecharge rien moi-meme : le script prend des chemins locaux.

## Tout detruire

Depuis PowerShell :

```
wsl --unregister voltius-capture
Remove-Item -Recurse -Force "$env:USERPROFILE\wsl-voltius-capture"
```

Cela supprime la distribution, la base fictive et l'application. Supprime ensuite le rootfs et le `.deb` telecharges si tu ne les veux plus.
