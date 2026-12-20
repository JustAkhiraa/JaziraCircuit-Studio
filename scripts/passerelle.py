#!/usr/bin/env python3
"""Passerelle locale de JaziraCircuit Studio (facultative).

Elle relaie les échanges d'un montage simulé vers de vrais services,
seulement vers les destinations écrites dans la commande :

    python3 scripts/passerelle.py http://localhost:3000 https://exemple.fr
    python3 scripts/passerelle.py mqtt://localhost:1883 ws://localhost:8080

HTTP passe demande par demande. MQTT et WebSocket passent par une liaison
qui reste ouverte (mqtts et wss : chiffrée, certificat vérifié).

Garanties : elle n'écoute que sur cet ordinateur (127.0.0.1), demande un jeton
tiré au hasard à chaque lancement, ne suit aucune redirection et limite la
taille des échanges. Aucune dépendance. Ctrl+C pour l'arrêter.
"""
import argparse
import base64
import binascii
import http.client
import json
import re
import secrets
import select
import socket
import ssl
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TAILLE_DEMANDE = 128 * 1024
TAILLE_REPONSE = 512 * 1024
DELAI = 10
LIAISONS = 8          # liaisons ouvertes en même temps, au plus
REPOS = 45            # secondes sans nouvelle de la page avant de fermer une liaison
PORTS = {"http": 80, "https": 443, "mqtt": 1883, "mqtts": 8883, "ws": 80, "wss": 443}
METHODES = {"GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"}
REFUSES = {"host", "connection", "content-length", "transfer-encoding", "cookie", "origin", "referer",
           "upgrade", "proxy-authorization", "te", "trailer", "keep-alive", "expect"}


def origine(texte):
    """« http://nom:port » en minuscules, sans chemin. None si l'adresse est incorrecte."""
    m = re.fullmatch(r"(https?|mqtts?|wss?)://([a-z\d.-]+|\[[\da-f:]+\])(?::(\d{1,5}))?/?", texte.strip().lower())
    if not m or (m[3] and not 0 < int(m[3]) < 65536):
        return None
    defaut = PORTS[m[1]]
    port = int(m[3]) if m[3] else defaut
    return f"{m[1]}://{m[2]}" + ("" if port == defaut else f":{port}")


def relayer(base, methode, chemin, entetes, corps):
    """Une seule demande, sans redirection. Rend le code, le type et le texte."""
    m = re.fullmatch(r"(https?)://(\[[^\]]+\]|[^:]+)(?::(\d+))?", base)
    nom, port = m[2].strip("[]"), int(m[3]) if m[3] else None
    if m[1] == "https":
        lien = http.client.HTTPSConnection(nom, port, timeout=DELAI, context=ssl.create_default_context())
    else:
        lien = http.client.HTTPConnection(nom, port, timeout=DELAI)
    try:
        lien.request(methode, chemin, body=corps.encode() if corps else None, headers=entetes)
        reponse = lien.getresponse()
        contenu = reponse.read(TAILLE_REPONSE + 1)
        if len(contenu) > TAILLE_REPONSE:
            raise ValueError("réponse trop longue")
        jeu = reponse.headers.get_content_charset() or "utf-8"
        try:
            texte = contenu.decode(jeu, "replace")
        except LookupError:
            texte = contenu.decode("utf-8", "replace")
        return reponse.status, reponse.headers.get("Content-Type", "text/plain"), texte
    finally:
        lien.close()


class Liaison:
    """Une connexion gardée ouverte pour MQTT ou WebSocket. Les octets passent sans être lus."""

    def __init__(self, base):
        m = re.fullmatch(r"(\w+)://(\[[^\]]+\]|[^:]+)(?::(\d+))?", base)
        nom = m[2].strip("[]")
        prise = socket.create_connection((nom, int(m[3] or PORTS[m[1]])), timeout=DELAI)
        if m[1] in ("mqtts", "wss"):
            try:
                prise = ssl.create_default_context().wrap_socket(prise, server_hostname=nom)
            except (OSError, ssl.SSLError):
                prise.close()
                raise
        self.base, self.prise, self.verrou, self.vue, self.finie = base, prise, threading.Lock(), time.monotonic(), False

    def envoyer(self, octets):
        self.vue = time.monotonic()
        with self.verrou:
            self.prise.sendall(octets)

    def recevoir(self, attente):
        """Ce qui est arrivé, en patientant au plus « attente » secondes."""
        fin = time.monotonic() + attente
        while not self.finie:
            self.vue = time.monotonic()
            pret = getattr(self.prise, "pending", lambda: 0)() or select.select([self.prise], [], [], max(0, min(0.5, fin - self.vue)))[0]
            if pret:
                with self.verrou:
                    self.prise.settimeout(0.2)
                    try:
                        recu = self.prise.recv(TAILLE_DEMANDE // 2)
                    except (TimeoutError, ssl.SSLWantReadError):
                        continue
                    finally:
                        self.prise.settimeout(DELAI)
                if not recu:
                    self.finie = True
                return recu
            if time.monotonic() >= fin:
                break
        return b""

    def fermer(self):
        self.finie = True
        try:
            self.prise.close()
        except OSError:
            pass


class Passerelle(BaseHTTPRequestHandler):
    server_version = "Passerelle"
    sys_version = ""

    def log_message(self, *_):
        pass

    def repondre(self, code, donnees):
        corps = json.dumps(donnees).encode()
        self.send_response(code)
        self.commun()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(corps)))
        self.end_headers()
        self.wfile.write(corps)

    def commun(self):
        # La page peut lire la réponse. Le jeton, lui, protège l'accès.
        self.send_header("Access-Control-Allow-Origin", self.headers.get("Origin") or "null")
        self.send_header("Vary", "Origin")
        self.send_header("Cache-Control", "no-store")

    def local(self):
        """Refuse un nom de domaine qui pointerait vers cette machine."""
        port = self.server.server_address[1]
        return self.headers.get("Host") in (f"127.0.0.1:{port}", f"localhost:{port}")

    def do_OPTIONS(self):
        if not self.local():
            return self.send_error(403)
        self.send_response(204)
        self.commun()
        self.send_header("Access-Control-Allow-Methods", "POST")
        self.send_header("Access-Control-Allow-Headers", "content-type, x-jazira-jeton")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Access-Control-Max-Age", "600")
        self.end_headers()

    taille_demande = TAILLE_DEMANDE

    def do_POST(self):
        demande = self.lire()
        if demande is not None:
            self.traiter(demande)

    def lire(self):
        """Contrôle l'appel (machine, jeton, taille) et rend la demande. None si une réponse est déjà partie."""
        if not self.local():
            return self.repondre(403, {"erreur": "Accès refusé."})
        if not secrets.compare_digest((self.headers.get("X-Jazira-Jeton") or "").encode(), self.server.jeton.encode()):
            time.sleep(0.3)
            return self.repondre(401, {"erreur": "Jeton incorrect. Copie celui affiché dans le terminal."})
        try:
            taille = int(self.headers.get("Content-Length") or 0)
            if not 0 <= taille <= self.taille_demande:
                return self.repondre(413, {"erreur": "Demande trop longue."})
            demande = json.loads(self.rfile.read(taille) or b"{}")
        except (ValueError, RecursionError):
            return self.repondre(400, {"erreur": "Demande illisible."})
        return demande if isinstance(demande, dict) else self.repondre(400, {"erreur": "Demande illisible."})

    def traiter(self, demande):
        if self.path == "/etat":
            return self.repondre(200, {"destinations": self.server.destinations})
        if self.path in ("/ouvrir", "/envoyer", "/recevoir", "/fermer"):
            return self.liaison(demande)
        if self.path != "/relais":
            return self.repondre(404, {"erreur": "Commande inconnue."})
        base = demande.get("origine")
        if not str(base).startswith("http"):
            return self.repondre(400, {"erreur": "Cette destination demande une liaison ouverte."})
        methode, chemin = str(demande.get("methode", "GET")).upper(), str(demande.get("chemin", "/"))
        if base not in self.server.destinations:
            print(f"  refusé   {base}")
            return self.repondre(403, {"erreur": "Destination non autorisée par la passerelle."})
        if methode not in METHODES or not re.fullmatch(r"/[\x21-\x7e]*", chemin) or len(chemin) > 4000:
            return self.repondre(400, {"erreur": "Demande incorrecte."})
        brut = demande.get("entetes")
        entetes = {str(k): str(v) for k, v in (brut if isinstance(brut, dict) else {}).items()
                   if re.fullmatch(r"[A-Za-z\d-]{1,60}", str(k)) and str(k).lower() not in REFUSES
                   and re.fullmatch(r"[\t\x20-\x7e]{0,4000}", str(v))}
        entetes.setdefault("User-Agent", "JaziraCircuit-Studio")
        debut = time.monotonic()
        try:
            code, genre, texte = relayer(base, methode, chemin, entetes, str(demande.get("corps") or ""))
        except (OSError, http.client.HTTPException, ValueError) as erreur:
            print(f"  échec    {methode} {base} · {type(erreur).__name__}")
            return self.repondre(502, {"erreur": f"Le service ne répond pas ({type(erreur).__name__})."})
        # Ni le chemin ni le contenu : une clé peut s'y trouver.
        print(f"  {code}      {methode} {base} · {round((time.monotonic() - debut) * 1000)} ms")
        self.repondre(200, {"statut": code, "type": genre, "corps": texte})

    def liaison(self, demande):
        """MQTT et WebSocket : ouvrir, envoyer, recevoir, fermer."""
        liaisons = self.server.liaisons
        if self.path == "/ouvrir":
            base = demande.get("origine")
            if base not in self.server.destinations:
                print(f"  refusé   {base}")
                return self.repondre(403, {"erreur": "Destination non autorisée par la passerelle."})
            if not re.match(r"(?:mqtt|ws)s?:", base):
                return self.repondre(400, {"erreur": "Cette destination passe par des demandes HTTP."})
            if len(liaisons) >= LIAISONS:
                return self.repondre(429, {"erreur": f"{LIAISONS} liaisons sont déjà ouvertes."})
            try:
                nouvelle = Liaison(base)
            except (OSError, ssl.SSLError) as erreur:
                print(f"  échec    {base} · {type(erreur).__name__}")
                return self.repondre(502, {"erreur": f"Le service ne répond pas ({type(erreur).__name__})."})
            cle = secrets.token_hex(8)
            liaisons[cle] = nouvelle
            print(f"  ouverte  {base}")
            return self.repondre(200, {"liaison": cle})
        cle = str(demande.get("liaison"))
        liaison = liaisons.get(cle)
        if not liaison:
            return self.repondre(200 if self.path == "/fermer" else 410, {"erreur": "Cette liaison est fermée.", "finie": True})
        try:
            if self.path == "/envoyer":
                liaison.envoyer(base64.b64decode(str(demande.get("octets") or ""), validate=True))
                return self.repondre(200, {})
            if self.path == "/recevoir":
                attente = demande.get("attente")
                recu = liaison.recevoir(max(0, min(8, attente)) if isinstance(attente, (int, float)) else 0)
                if liaison.finie:
                    liaisons.pop(cle, None)
                    liaison.fermer()
                    print(f"  fermée   {liaison.base} · par le service")
                return self.repondre(200, {"octets": base64.b64encode(recu).decode(), "finie": liaison.finie})
        except binascii.Error:
            return self.repondre(400, {"erreur": "Octets illisibles."})
        except (OSError, ValueError) as erreur:
            liaisons.pop(cle, None)
            liaison.fermer()
            return self.repondre(502, {"erreur": f"Liaison perdue ({type(erreur).__name__}).", "finie": True})
        liaisons.pop(cle, None)
        liaison.fermer()
        print(f"  fermée   {liaison.base}")
        return self.repondre(200, {"finie": True})


def menage(serveur):
    """Ferme les liaisons que la page ne lit plus : onglet fermé, simulation arrêtée."""
    while True:
        time.sleep(5)
        for cle, liaison in list(serveur.liaisons.items()):
            if time.monotonic() - liaison.vue > REPOS:
                serveur.liaisons.pop(cle, None)
                liaison.fermer()
                print(f"  fermée   {liaison.base} · plus de nouvelles de la page")


def ouvrir(destinations, port=8766, classe=Passerelle):
    serveur = ThreadingHTTPServer(("127.0.0.1", port), classe)
    serveur.daemon_threads = True
    serveur.liaisons = {}
    threading.Thread(target=menage, args=(serveur,), daemon=True).start()
    serveur.destinations = destinations
    serveur.jeton = secrets.token_hex(16)
    return serveur


def main():
    lecteur = argparse.ArgumentParser(description="Passerelle locale de JaziraCircuit Studio.")
    lecteur.add_argument("destinations", nargs="+", help="adresses autorisées, par exemple http://localhost:3000")
    lecteur.add_argument("--port", type=int, default=8766)
    choix = lecteur.parse_args()
    liste = [origine(d) for d in choix.destinations]
    if None in liste:
        lecteur.error("Écris chaque destination comme http://localhost:3000, sans chemin.")
    try:
        serveur = ouvrir(list(dict.fromkeys(liste)), choix.port)
    except OSError as erreur:
        sys.exit(f"Impossible d'ouvrir le port {choix.port} : {erreur.strerror}.")
    print(f"Passerelle ouverte sur http://127.0.0.1:{serveur.server_address[1]}")
    print("Destinations autorisées : " + ", ".join(serveur.destinations))
    print("Jeton à copier dans le studio : " + serveur.jeton)
    print("Ctrl+C pour arrêter. Les échanges s'affichent ici.", flush=True)
    try:
        serveur.serve_forever()
    except KeyboardInterrupt:
        print("\nPasserelle fermée.")


if __name__ == "__main__":
    main()
