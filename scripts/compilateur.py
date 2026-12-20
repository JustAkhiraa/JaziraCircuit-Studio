#!/usr/bin/env python3
"""Compilateur local de JaziraCircuit Studio (facultatif).

Il compile le programme du studio avec Arduino CLI, déjà installé sur cet ordinateur :

    python3 scripts/compilateur.py

Le studio reçoit les erreurs du vrai compilateur, la place prise et, pour Uno et Nano,
le programme avec ses symboles. Rien n'est installé ni envoyé dans une carte.

Garanties : il n'écoute que sur cet ordinateur (127.0.0.1) et demande un jeton tiré au
hasard à chaque lancement. Un programme déjà compilé avec les mêmes versions est repris
tel quel. Aucune dépendance Python. Ctrl+C pour l'arrêter.
"""
import argparse
import base64
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path

sys.dont_write_bytecode = True
from passerelle import Passerelle, ouvrir  # noqa: E402

CIBLE = re.compile(r"[\w-]+:[\w-]+:[\w-]+(?::[\w=,.-]+)?")
FICHIER = re.compile(r"[A-Za-z0-9_-]{1,45}\.(?:ino|h|hpp|c|cpp|S)")
BIBLIOTHEQUE = re.compile(r"[\w][\w .&()'+-]{0,80}(?:@[\w.+-]{1,30})?")
# Un croquis reçu d'ailleurs ne doit pas recopier un fichier de cet ordinateur dans le programme.
HORS_PROJET = re.compile(r"\.\s*incbin|#\s*(?:include|import|embed)[^\n]*(?:\.\.[/\\]|[<\"]\s*[/~\\]|[<\"]\s*[A-Za-z]:)")
GARDES = 30
UN_SEUL = threading.Lock()


def outil():
    for nom in (os.environ.get("ARDUINO_CLI"), shutil.which("arduino-cli"),
                "/Applications/Arduino IDE.app/Contents/Resources/app/lib/backend/resources/arduino-cli"):
        if nom and os.path.exists(nom):
            return nom
    return None


def lancer(cli, *arguments, delai=60):
    return subprocess.run([cli, *arguments], capture_output=True, text=True, errors="replace", timeout=delai,
                          stdin=subprocess.DEVNULL)


def lire_json(cli, *arguments):
    try:
        return json.loads(lancer(cli, *arguments, "--json").stdout or "{}")
    except (ValueError, subprocess.TimeoutExpired):
        return {}


def inventaire(cli):
    """Version de l'outil, cœurs et bibliothèques posés sur cet ordinateur."""
    coeurs = [{"id": c["id"], "version": c.get("installed_version", "")}
              for c in lire_json(cli, "core", "list").get("platforms", []) if c.get("installed_version")]
    biblis = [{"nom": b["library"]["name"], "version": b["library"].get("version", "")}
              for b in lire_json(cli, "lib", "list").get("installed_libraries") or []]
    return {"outil": lire_json(cli, "version").get("VersionString", "?"), "coeurs": coeurs, "bibliotheques": biblis}


def erreurs(texte, dossier):
    """« fichier:ligne:colonne: error: message » du compilateur, sans les chemins de l'ordinateur."""
    liste = []
    for ligne in texte.splitlines():
        m = re.match(r"(.*?):(\d+):(?:(\d+):)?\s*(fatal error|error|warning):\s*(.+)", ligne)
        if not m:
            continue
        nom = Path(m[1]).name
        dans = Path(m[1]).parent == dossier or not Path(m[1]).is_absolute()
        message = re.sub(r"/(?:[^\s:'\"/]+/)+", "", m[5])[:300]
        p = {"fichier": "sketch.ino" if nom == "croquis.ino" else nom, "ligne": int(m[2]), "colonne": int(m[3] or 0),
             "niveau": "attention" if m[4] == "warning" else "erreur", "texte": message, "projet": dans}
        if p not in liste:
            liste.append(p)
    if not liste:
        utiles = [x for x in texte.splitlines() if re.search(r"error|erreur|undefined|multiple definition", x, re.I)]
        liste = [{"fichier": "", "ligne": 0, "colonne": 0, "niveau": "erreur", "projet": False,
                  "texte": re.sub(r"/(?:[^\s:'\"/]+/)+", "", x)[:300]} for x in utiles[:10]]
    return sorted(liste, key=lambda p: p["niveau"] != "erreur")[:40]


def compiler(cli, reserve, demande):
    """Compile, ou reprend un résultat identique. Rend (code HTTP, réponse)."""
    cible, fichiers, voulues = demande.get("cible"), demande.get("fichiers"), demande.get("bibliotheques") or []
    if not isinstance(cible, str) or not CIBLE.fullmatch(cible):
        return 400, {"erreur": "Carte inconnue du compilateur."}
    if not isinstance(fichiers, dict) or not isinstance(fichiers.get("sketch.ino"), str) or len(fichiers) > 40:
        return 400, {"erreur": "Programme absent."}
    if not isinstance(voulues, list) or len(voulues) > 40 or not all(isinstance(b, str) and BIBLIOTHEQUE.fullmatch(b) for b in voulues):
        return 400, {"erreur": "Liste de bibliothèques incorrecte."}
    for nom, texte in fichiers.items():
        if not FICHIER.fullmatch(nom) or not isinstance(texte, str) or (nom.endswith(".ino") and nom != "sketch.ino") or nom.lower() == "croquis.ino":
            return 400, {"erreur": f"Nom de fichier refusé : {nom[:60]}."}
        if HORS_PROJET.search(texte.replace("\\\n", "")):
            return 400, {"erreur": f"{nom} demande un fichier en dehors du projet. Refusé."}
    etat = inventaire(cli)
    coeur = next((c for c in etat["coeurs"] if cible.startswith(c["id"] + ":")), None)
    if not coeur:
        paquet = ":".join(cible.split(":")[:2])
        return 409, {"erreur": f"Le cœur {paquet} n'est pas installé.", "commande": f"arduino-cli core install {paquet}"}
    posees = {b["nom"].lower(): b["version"] for b in etat["bibliotheques"]}
    manque = []
    for b in voulues:
        nom, _, version = b.partition("@")
        if nom.lower() not in posees or (version and posees[nom.lower()] != version):
            manque.append(b)
    if manque:
        return 409, {"erreur": "Bibliothèques absentes ou d'une autre version : " + ", ".join(manque) + ".",
                     "commande": "arduino-cli lib install --no-deps " + " ".join(f'"{b}"' for b in manque)}
    # Mêmes fichiers, même cible, mêmes versions : même résultat.
    empreinte = hashlib.sha256(json.dumps([cible, coeur, etat["outil"], sorted(posees.items()), sorted(voulues),
                                           sorted(fichiers.items())], ensure_ascii=False).encode()).hexdigest()[:24]
    range_ = reserve / (empreinte + ".json")
    if range_.exists():
        try:
            reponse = json.loads(range_.read_text("utf8"))
            os.utime(range_)
            return 200, {**reponse, "repris": True}
        except (ValueError, OSError):
            range_.unlink(missing_ok=True)
    travail = reserve / "travail"
    shutil.rmtree(travail, ignore_errors=True)
    croquis, sortie = travail / "croquis", travail / "sortie"
    croquis.mkdir(parents=True)
    for nom, texte in fichiers.items():
        (croquis / ("croquis.ino" if nom == "sketch.ino" else nom)).write_text(texte, "utf8")
    debut = time.monotonic()
    try:
        r = lancer(cli, "compile", "--json", "--warnings", "default", "-b", cible, "--build-path", str(sortie), str(croquis), delai=420)
        brut = json.loads(r.stdout or "{}")
        duree = round(time.monotonic() - debut, 1)
        fautes = erreurs(brut.get("compiler_err", "") or r.stderr, croquis)
        if r.returncode or not brut.get("success", True):
            autre = str(brut.get("error") or "Le compilateur a refusé le programme.")
            return 422, {"erreur": "Le programme ne se compile pas.", "problemes": fautes or [
                {"fichier": "", "ligne": 0, "colonne": 0, "niveau": "erreur", "projet": False, "texte": re.sub(r"/(?:[^\s:'\"/]+/)+", "", autre)[:300]}], "duree": duree}
        resultat = brut.get("builder_result", {})
        reponse = {
            "construction": {"cible": cible, "coeur": coeur["id"], "version": coeur["version"], "outil": etat["outil"], "empreinte": empreinte,
                             "bibliotheques": [{"nom": b["name"], "version": b.get("version", "")} for b in resultat.get("used_libraries") or []
                                               if b.get("location") != "platform"]},
            "taille": [{"nom": s["name"], "octets": s["size"], "maximum": s["max_size"]} for s in resultat.get("executable_sections_size") or []],
            "problemes": fautes, "duree": duree}
        elf = sortie / "croquis.ino.elf"
        if cible.split(":")[:3] in (["arduino", "avr", "uno"], ["arduino", "avr", "nano"]) and elf.stat().st_size < 12_000_000:
            reponse["elf"] = base64.b64encode(elf.read_bytes()).decode()
        range_.write_text(json.dumps(reponse), "utf8")
        anciens = sorted(reserve.glob("*.json"), key=lambda f: f.stat().st_mtime, reverse=True)
        for vieux in anciens[GARDES:]:
            vieux.unlink(missing_ok=True)
        return 200, reponse
    except subprocess.TimeoutExpired:
        return 504, {"erreur": "La compilation dure plus de 7 minutes. Arrêtée."}
    except (OSError, ValueError) as erreur:
        return 500, {"erreur": f"Compilation impossible ({type(erreur).__name__})."}
    finally:
        shutil.rmtree(travail, ignore_errors=True)


class Compilateur(Passerelle):
    server_version = "Compilateur"
    taille_demande = 1024 * 1024

    def traiter(self, demande):
        if self.path == "/etat":
            return self.repondre(200, {"service": "compilateur", **inventaire(self.server.cli)})
        if self.path != "/compiler":
            return self.repondre(404, {"erreur": "Commande inconnue."})
        if not UN_SEUL.acquire(timeout=1):
            return self.repondre(429, {"erreur": "Une compilation est déjà en cours."})
        try:
            code, reponse = compiler(self.server.cli, self.server.reserve, demande)
        finally:
            UN_SEUL.release()
        print(f"  {code}      {str(demande.get('cible'))[:60]} · " + ("déjà compilé" if reponse.get("repris") else f"{reponse.get('duree', 0)} s"), flush=True)
        self.repondre(code, reponse)


def main():
    lecteur = argparse.ArgumentParser(description="Compilateur local de JaziraCircuit Studio.")
    lecteur.add_argument("--port", type=int, default=8767)
    lecteur.add_argument("--reserve", type=Path, default=Path.home() / ".cache" / "jaziracircuit", help="dossier des programmes déjà compilés")
    choix = lecteur.parse_args()
    cli = outil()
    if not cli:
        sys.exit("Arduino CLI est introuvable. Installe-le, puis relance. Variable possible : ARDUINO_CLI.")
    choix.reserve.mkdir(parents=True, exist_ok=True, mode=0o700)
    try:
        serveur = ouvrir([], choix.port, Compilateur)
    except OSError as erreur:
        sys.exit(f"Impossible d'ouvrir le port {choix.port} : {erreur.strerror}.")
    serveur.cli, serveur.reserve = cli, choix.reserve.resolve()
    print(f"Compilateur ouvert sur http://127.0.0.1:{serveur.server_address[1]}")
    print("Jeton à copier dans le studio : " + serveur.jeton)
    print("Ctrl+C pour arrêter.", flush=True)
    try:
        serveur.serve_forever()
    except KeyboardInterrupt:
        print("\nCompilateur fermé.")


if __name__ == "__main__":
    main()
