#!/usr/bin/env bash
# Keep only the newest N GitHub Releases (and Actions artifacts) and delete all older ones.
set -euo pipefail

REPO="${GITHUB_REPOSITORY:?Set GITHUB_REPOSITORY (owner/repo)}"
KEEP="${KEEP_RELEASES:-2}"
[[ "$KEEP" =~ ^[1-9][0-9]*$ ]] || { echo "KEEP_RELEASES must be a positive integer" >&2; exit 2; }

echo "Checking releases in ${REPO} (keeping latest ${KEEP})..."
releases_json=$(gh api "repos/${REPO}/releases?per_page=100" --paginate | jq -s 'add // []')

old_releases=$(printf '%s' "$releases_json" | jq -r --argjson keep "$KEEP" '
  map(select(.draft == false))
  | sort_by(.published_at // .created_at)
  | reverse
  | .[$keep:]
  | .[]
  | "\(.id)\t\(.tag_name)"
')

if [[ -z "$old_releases" ]]; then
  echo "No old releases to delete."
else
  while IFS=$'\t' read -r rel_id tag; do
    [[ -n "$rel_id" ]] || continue
    echo "Deleting release ${tag} (id=${rel_id}) and its tag..."
    if [[ -n "$tag" && "$tag" != "null" ]]; then
      gh release delete "$tag" --repo "$REPO" --yes --cleanup-tag
    else
      gh api -X DELETE "repos/${REPO}/releases/${rel_id}"
    fi
  done <<< "$old_releases"
fi

echo "Checking Actions artifacts in ${REPO} (keeping latest ${KEEP})..."
artifacts_json=$(gh api "repos/${REPO}/actions/artifacts?per_page=100" --paginate | jq -s '[.[].artifacts[]?]')

old_artifacts=$(printf '%s' "$artifacts_json" | jq -r --argjson keep "$KEEP" '
  map(select(.expired == false))
  | sort_by(.created_at)
  | reverse
  | .[$keep:]
  | .[]
  | "\(.id)\t\(.name)"
')

if [[ -z "$old_artifacts" ]]; then
  echo "No old Actions artifacts to delete."
else
  while IFS=$'\t' read -r art_id art_name; do
    [[ -n "$art_id" ]] || continue
    echo "Deleting Actions artifact ${art_name} (id=${art_id})..."
    gh api -X DELETE "repos/${REPO}/actions/artifacts/${art_id}"
  done <<< "$old_artifacts"
fi

echo "Cleanup complete."
