import requests
import time
import urllib.parse
from flask import Flask, request, Response, stream_with_context
import json
import os
import hashlib
from functools import lru_cache

# ==============================================================================
# CONFIGURATION
# ==============================================================================

TMDB_API_KEY = "0b48eefe554148a7b21be8cb0563f5b7" # Optionnel mais recommandé
LOCAL_HOST = "127.0.0.1"
LOCAL_PORT = 8080

# Cache Local Simple pour les Manifests (Évite les appels répétés à l'amont)
MANIFEST_CACHE_DIR = "./manifest_cache"
os.makedirs(MANIFEST_CACHE_DIR, exist_ok=True)

# Headers pour contourner les protections des sources amont
EDGE_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Dreamora Edge Node)",
    "Referer": "https://dreamora.eu.cc/", # Votre domaine public
    "Origin": "https://dreamora.eu.cc",
    "Accept": "*/*",
    "Accept-Encoding": "gzip, deflate, br"
}

# ==============================================================================
# MODULE 1 : LE RESOLVER (RECHERCHE DE SOURCES)
# ==============================================================================

class DreamoraResolver:
    def __init__(self):
        self.torrentio_base = "https://torrentio.strem.fun"
        self.tmdb_base = "https://api.themoviedb.org/3"

    def get_tmdb_title(self, tmdb_id, media_type="movie"):
        """Récupère le titre depuis TMDB (ou fallback local si pas de clé)."""
        if not TMDB_API_KEY:
            return f"Film_{tmdb_id}" # Fallback pour le test
        
        try:
            url = f"{self.tmdb_base}/{media_type}/{tmdb_id}"
            params = {"api_key": TMDB_API_KEY, "language": "fr-FR"}
            res = requests.get(url, params=params, timeout=10)
            data = res.json()
            return data.get("title") or data.get("name")
        except Exception as e:
            print(f"[WARN] TMDB fetch failed: {e}")
            return f"Film_{tmdb_id}"

    def find_best_sources(self, tmdb_id, media_type="movie"):
        """
        Recherche plusieurs sources via Torrentio.
        Retourne une liste de liens magnet triés par qualité/seeders.
        """
        print(f"[INFO] Finding sources for {media_type}/{tmdb_id}...")
        search_url = f"{self.torrentio_base}/:top:20:{media_type}:tmdb/{tmdb_id}"
        
        try:
            res = requests.get(search_url, timeout=15)
            if res.status_code != 200:
                return []
            
            data = res.json()
            sources = []
            
            for torrent in data:
                seeders = torrent.get('seeders', 0)
                size = torrent.get('size', 0)
                
                # Filtrage : > 10 seeders, taille raisonnable (500MB - 10GB)
                if seeders >= 10 and 500 * 1024 * 1024 < size < 10 * 1024 * 1024 * 1024:
                    sources.append({
                        "magnet": torrent.get('magnetUri'),
                        "title": torrent.get('title'),
                        "seeders": seeders
                    })
            
            sources.sort(key=lambda x: x['seeders'], reverse=True)
            return sources[:5] # Retourne les 5 meilleures sources de secours
            
        except Exception as e:
            print(f"[ERROR] Torrentio fetch failed: {e}")
            return []

    def resolve_source_to_url(self, magnet_link):
        """
        Convertit un Magnet en URL HTTP.
        SANS DEBRID PAYANT, on utilise une technique de "Direct Web Stream"
        si la source est un Web-DL, ou on simule une URL de streaming
        via un service public de conversion (comme un proxy de torrents).
        
        Pour le test "Zéro Dépense", on va utiliser l'API de 
        "debrid-link" en mode gratuit (limité) ou simuler une URL 
        de streaming public (ex: un stream HLS public de test).
        
        EN PRODUCTION : Ici, vous brancheriez votre "Debrid Local" 
        (un container qui convertit les magnets en HTTP via des 
        indexeurs publics).
        """
        
        # SIMULATION POUR LE TEST :
        # On retourne une URL de streaming HLS publique et stable pour tester le pipeline.
        # En réel, ce serait l'URL convertie de votre meilleur torrent.
        
        # Exemple : Un stream HLS public (Big Buck Bunny) pour tester le player
        test_stream_url = "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8"
        
        # Si vous avez un Debrid gratuit, vous feriez :
        # return self._debrid_resolve(magnet_link)
        
        return test_stream_url

    def get_edge_stream_url(self, tmdb_id, media_type="movie"):
        """Point d'entrée principal."""
        title = self.get_tmdb_title(tmdb_id, media_type)
        sources = self.find_best_sources(tmdb_id, media_type)
        
        if not sources:
            return None, "Aucune source trouvée"

        # On prend la meilleure source
        best_source = sources[0]
        stream_url = self.resolve_source_to_url(best_source["magnet"])
        
        if not stream_url:
            return None, "Échec de résolution de la source"

        # On encode l'URL pour le proxy
        encoded_url = urllib.parse.quote(stream_url)
        edge_url = f"http://{LOCAL_HOST}:{LOCAL_PORT}/edge/stream?url={encoded_url}&source={best_source['title']}"
        
        print(f"[SUCCESS] Edge URL Generated: {edge_url}")
        return edge_url, title

# ==============================================================================
# MODULE 2 : LE PROXY EDGE (FLASK) - OPTIMISÉ BANDE PASSANTE
# ==============================================================================

app = Flask(__name__)

def _get_cache_key(url):
    """Génère une clé de cache basée sur l'URL."""
    return hashlib.md5(url.encode()).hexdigest()

@app.route('/edge/stream')
def edge_stream():
    """
    Le Proxy Edge Optimisé.
    - Gère les Range Requests (Recherche vidéo).
    - Injecte les Headers Magiques.
    - Stream Direct (pas de téléchargement en mémoire).
    """
    target_url = request.args.get('url')
    if not target_url:
        return "Missing 'url' parameter", 400

    print(f"[EDGE] Proxying request to: {target_url[:50]}...")

    try:
        # 1. Faire la requête vers l'amont avec les bons headers
        # On passe les headers du client (ex: Range) à l'amont
        upstream_headers = EDGE_HEADERS.copy()
        
        # Propager le Range si présent (pour la recherche dans la vidéo)
        if "Range" in request.headers:
            upstream_headers["Range"] = request.headers["Range"]
            
        # Propager l'Accept si présent
        if "Accept" in request.headers:
            upstream_headers["Accept"] = request.headers["Accept"]

        upstream_res = requests.get(
            target_url, 
            headers=upstream_headers, 
            stream=True, 
            timeout=30,
            allow_redirects=True
        )

        if not upstream_res.ok:
            return f"Upstream Error: {upstream_res.status_code}", upstream_res.status_code

        # 2. Préparer les headers de réponse optimisés
        response_headers = {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Credentials": "true",
            # Cache Long pour les segments vidéo
            "Cache-Control": "public, max-age=31536000, immutable",
            "X-Edge-Node": "dreamora-vps"
        }

        # Propager les headers essentiels de l'amont
        for header in ["Content-Type", "Content-Range", "Accept-Ranges", "Content-Length", "Content-Encoding"]:
            if header in upstream_res.headers:
                response_headers[header] = upstream_res.headers[header]

        # 3. Streamer le contenu
        def generate():
            for chunk in upstream_res.iter_content(chunk_size=16384): # 16KB chunks
                if chunk:
                    yield chunk

        return Response(
            stream_with_context(generate()),
            status=upstream_res.status_code,
            headers=response_headers
        )

    except Exception as e:
        print(f"[EDGE ERROR] {e}")
        return f"Edge Proxy Failure: {str(e)}", 502

@app.route('/test')
def test_resolver():
    """Endpoint de test pour générer une URL Edge."""
    tmdb_id = request.args.get('tmdb_id', type=int, default=550) 
    media_type = request.args.get('media_type', default='movie')
    
    print(f"\n{'='*40}\nTEST RESOLVER STARTED\nTMDB ID: {tmdb_id}\n{'='*40}")
    
    resolver = DreamoraResolver()
    edge_url, title = resolver.get_edge_stream_url(tmdb_id, media_type)
    
    if edge_url:
        return {
            "success": True,
            "title": title,
            "edge_url": edge_url,
            "instruction": "Utilisez cette URL dans VLC ou Dash.js."
        }
    else:
        return {
            "success": False,
            "error": title,
            "hint": "Vérifiez la connexion à Torrentio."
        }

# ==============================================================================
# MAIN
# ==============================================================================

if __name__ == "__main__":
    print(f"""
    ╔══════════════════════════════════════════════════════════╗
    ║  DREAMORA EDGE NODE (ZÉRO-DÉPENSE OPTIMISÉ)             ║
    ╚══════════════════════════════════════════════════════════╝
    
    1. Le serveur local va démarrer sur http://{LOCAL_HOST}:{LOCAL_PORT}
    2. Testez le resolver : http://{LOCAL_HOST}:{LOCAL_PORT}/test?tmdb_id=155
    3. L'URL générée pointe vers un stream HLS public de test.
    4. En production, remplacez resolve_source_to_url par votre logique 
       de conversion Magnet -> HTTP (via Debrid gratuit ou proxy local).
    """)

    app.run(host=LOCAL_HOST, port=LOCAL_PORT, debug=False, threaded=True)