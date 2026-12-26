#!/usr/bin/env bash
#
# Déploie sur O2switch le code poussé sur GitHub (branche main).
#
#   bash scripts/deploy.sh            déploie
#   bash scripts/deploy.sh --simuler  affiche ce qui serait envoyé, sans rien changer
#   bash scripts/deploy.sh --reconstruire
#                                     refait le build même sans nouveau commit :
#                                     après un changement de .env.local sur le
#                                     serveur (les NEXT_PUBLIC_ sont figées au build)
#
# Principe : le serveur (~/mlcbois) n'est pas un dépôt git. Il retient dans
# .deployed-commit le dernier commit déployé ; le script n'envoie que les
# fichiers modifiés depuis ce commit, puis reconstruit le site.
#
# Sécurité :
#   - refuse de partir si des modifications ne sont pas commitées ou poussées ;
#   - sauvegarde les fichiers remplacés et le build en cours avant d'y toucher ;
#   - si le build échoue, remet tout en l'état et NE redémarre PAS : le site
#     actuel reste en ligne ;
#   - garde les cinq dernières sauvegardes dans ~/deploy-backups.
#
# Prérequis : l'alias SSH « o2switch » (~/.ssh/config) et l'adresse IP du poste
# autorisée dans cPanel → Autorisation SSH (port 22).

set -euo pipefail

SSH_HOST="o2switch"
SITE_URL="https://mlc-bois.com"
BRANCH="main"
SIMULER=0; RECONSTRUIRE=0
[ "${1:-}" = "--simuler" ] && SIMULER=1
[ "${1:-}" = "--reconstruire" ] && RECONSTRUIRE=1

rouge() { printf '\033[31m%s\033[0m\n' "$*"; }
vert() { printf '\033[32m%s\033[0m\n' "$*"; }
etape() { printf '\n\033[1m▶ %s\033[0m\n' "$*"; }
ssh_q() { ssh -o ConnectTimeout=20 -o LogLevel=ERROR "$SSH_HOST" "$@"; }

cd "$(git rev-parse --show-toplevel)"

# ---- 1. Le code local est-il prêt ? ----
etape "Vérification du code local"
if [ "$(git rev-parse --abbrev-ref HEAD)" != "$BRANCH" ]; then
  rouge "Vous n'êtes pas sur la branche $BRANCH."; exit 1
fi
if [ -n "$(git status --porcelain)" ]; then
  rouge "Des modifications ne sont pas commitées :"; git status --short; exit 1
fi
git fetch -q origin "$BRANCH"
if [ "$(git rev-parse HEAD)" != "$(git rev-parse "origin/$BRANCH")" ]; then
  rouge "Le code local et GitHub diffèrent. Faites d'abord : git pull puis git push."; exit 1
fi
COMMIT="$(git rev-parse HEAD)"
echo "Commit à déployer : $(git log --oneline -1)"

# ---- 2. Le serveur répond-il ? ----
etape "Connexion au serveur"
if ! DEPLOYED="$(ssh_q 'cat ~/mlcbois/.deployed-commit 2>/dev/null || echo AUCUN')"; then
  IP="$(curl -s -m 10 https://ifconfig.me || echo '?')"
  rouge "Connexion SSH impossible."
  echo "Si votre adresse IP a changé, ajoutez $IP dans cPanel → Autorisation SSH (port 22)."
  exit 1
fi
if [ "$DEPLOYED" = "AUCUN" ] || ! git cat-file -e "$DEPLOYED^{commit}" 2>/dev/null; then
  rouge "Le serveur n'indique pas de commit déployé connu ($DEPLOYED)."
  echo "Comparez le serveur au dépôt avant d'écrire ~/mlcbois/.deployed-commit à la main."
  exit 1
fi
if [ "$DEPLOYED" = "$COMMIT" ] && [ $RECONSTRUIRE = 0 ]; then
  vert "Le site est déjà à jour ($(git log --oneline -1 "$COMMIT"))."; exit 0
fi

# ---- 3. Ce qui change ----
etape "Changements depuis le dernier déploiement"
git log --oneline "$DEPLOYED..$COMMIT"
CHANGED="$(git diff --name-only --no-renames --diff-filter=d "$DEPLOYED" "$COMMIT")"
DELETED="$(git diff --name-only --no-renames --diff-filter=D "$DEPLOYED" "$COMMIT")"
echo "Fichiers envoyés : $(printf '%s' "$CHANGED" | grep -c . || true) · supprimés : $(printf '%s' "$DELETED" | grep -c . || true)"

NEED_NPM=0;    printf '%s\n' "$CHANGED" "$DELETED" | grep -qxE 'package(-lock)?\.json' && NEED_NPM=1
NEED_PRISMA=0; printf '%s\n' "$CHANGED" "$DELETED" | grep -qE '^prisma/|^prisma\.config\.ts$' && NEED_PRISMA=1
[ $NEED_NPM = 1 ] && echo "→ dépendances modifiées : npm install sera lancé"
[ $NEED_PRISMA = 1 ] && echo "→ base de données modifiée : migrations Prisma appliquées"

if [ $SIMULER = 1 ]; then
  printf '%s\n' "$CHANGED" | sed 's/^/  + /'
  printf '%s\n' "$DELETED" | grep . | sed 's/^/  - /' || true
  vert "Simulation terminée, rien n'a été envoyé."; exit 0
fi

# ---- 4. Envoi ----
etape "Envoi des fichiers"
ssh_q 'rm -rf ~/deploy-staging && mkdir -p ~/deploy-staging'
printf '%s\n' "$CHANGED" | grep . > /dev/null 2>&1 && \
  git -c core.autocrlf=false archive --format=tar "$COMMIT" -- $CHANGED | ssh_q 'cat > ~/deploy-staging/payload.tar'
printf '%s\n' "$CHANGED" | grep . | ssh_q 'cat > ~/deploy-staging/changed.txt' || ssh_q ': > ~/deploy-staging/changed.txt'
printf '%s\n' "$DELETED" | grep . | ssh_q 'cat > ~/deploy-staging/deleted.txt' || ssh_q ': > ~/deploy-staging/deleted.txt'

# ---- 5. Sur le serveur : sauvegarde, installation, build, redémarrage ----
etape "Build sur le serveur (quelques minutes)"
set +e
ssh -o ConnectTimeout=20 -o LogLevel=ERROR -o ServerAliveInterval=30 "$SSH_HOST" \
  bash -s -- "$COMMIT" "$NEED_NPM" "$NEED_PRISMA" <<'DISTANT'
COMMIT="$1"; NEED_NPM="$2"; NEED_PRISMA="$3"
APP="$HOME/mlcbois"; ST="$HOME/deploy-staging"
BK="$HOME/deploy-backups/$(date +%Y%m%d-%H%M%S)"
# Le script d'activation de cPanel lit des variables non définies : il doit
# être chargé avant d'activer set -u.
source "$HOME/nodevenv/mlcbois/22/bin/activate" || exit 1
set -u
cd "$APP" || exit 1
mkdir -p "$BK"

# Sauvegarde : fichiers qui vont être remplacés ou supprimés, liste des
# nouveaux fichiers, build en cours (sans son cache).
: > "$BK/existing.txt"; : > "$BK/new.txt"
cat "$ST/changed.txt" "$ST/deleted.txt" | while IFS= read -r f; do
  [ -z "$f" ] && continue
  if [ -e "$f" ]; then echo "$f" >> "$BK/existing.txt"; else echo "$f" >> "$BK/new.txt"; fi
done
[ -s "$BK/existing.txt" ] && tar cf "$BK/files.tar" -T "$BK/existing.txt"
rsync -a --exclude cache .next/ "$BK/next/"
cp -f .deployed-commit "$BK/" 2>/dev/null
echo "Sauvegarde : $BK"

restaurer() {
  echo "!! Échec : remise en l'état précédent"
  [ -f "$BK/files.tar" ] && tar xf "$BK/files.tar"
  [ -s "$BK/new.txt" ] && xargs -d '\n' rm -f < "$BK/new.txt"
  rm -rf .next && mkdir .next && rsync -a "$BK/next/" .next/
  if [ "$NEED_NPM" = 1 ]; then npm install --no-audit --no-fund > "$HOME/npm-install.log" 2>&1; fi
  echo "Ancienne version restaurée. Le site n'a pas été redémarré."
  exit 1
}

[ -f "$ST/payload.tar" ] && tar xf "$ST/payload.tar"
[ -s "$ST/deleted.txt" ] && xargs -d '\n' rm -f < "$ST/deleted.txt"

if [ "$NEED_NPM" = 1 ]; then
  echo "npm install…"
  npm install --no-audit --no-fund > "$HOME/npm-install.log" 2>&1 || { tail -20 "$HOME/npm-install.log"; restaurer; }
fi
if [ "$NEED_PRISMA" = 1 ]; then
  echo "Migrations Prisma…"
  { npx prisma generate && npx prisma migrate deploy; } > "$HOME/migrate.log" 2>&1 || { tail -20 "$HOME/migrate.log"; restaurer; }
fi

# Deux processus de build, l'application en ligne en plus, frôlent la limite de
# mémoire du compte O2switch : un worker peut être tué (SIGABRT). On retente
# alors une fois avec un seul processus, plus lent mais plus léger.
echo "next build…"
if ! NEXT_BUILD_CPUS=2 npx next build --webpack > "$HOME/build.log" 2>&1; then
  grep -v "Generating static" "$HOME/build.log" | tail -5
  echo "Nouvel essai avec un seul processus…"
  if ! NEXT_BUILD_CPUS=1 npx next build --webpack > "$HOME/build.log" 2>&1; then
    grep -v "Generating static" "$HOME/build.log" | tail -30; restaurer
  fi
fi

echo "$COMMIT" > .deployed-commit
mkdir -p tmp && touch tmp/restart.txt
rm -rf "$BK/next"
ls -1d "$HOME"/deploy-backups/*/ | head -n -5 | xargs -r rm -rf
rm -rf "$ST"
echo "Build réussi, site redémarré."
DISTANT
STATUT=$?
set -e
if [ $STATUT -ne 0 ]; then
  rouge "Déploiement annulé : le site en ligne n'a pas changé. Journal : ssh $SSH_HOST 'cat ~/build.log'"
  exit 1
fi

# ---- 6. Vérification ----
etape "Vérification de $SITE_URL"
for i in 1 2 3 4 5 6; do
  sleep 10
  CODE="$(curl -s -m 60 -o /dev/null -w '%{http_code}' "$SITE_URL/?deploy=$RANDOM" || true)"
  if [ "$CODE" = "200" ]; then vert "Déployé : $(git log --oneline -1 "$COMMIT") — le site répond (HTTP 200)."; exit 0; fi
  echo "HTTP $CODE, nouvel essai…"
done
rouge "Le site ne répond pas correctement (HTTP $CODE). Vérifiez $SITE_URL et ~/build.log."
exit 1
