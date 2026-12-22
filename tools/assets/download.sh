#!/usr/bin/env bash
# Download the source maps, star catalogue and fonts that the build scripts read.
#
#   tools/assets/download.sh [folder] [filter]
#
# The folder defaults to ./raw. With a filter, only files whose path contains that text are fetched
# (for example: tools/assets/download.sh raw Pluto). Finished files are skipped, so the script can be
# stopped and started again. Everything together is about 4.4 GB.
set -euo pipefail

RAW=$(mkdir -p "${1:-raw}" && cd "${1:-raw}" && pwd)
FILTER=${2:-}
BUCKET=https://asc-pds-services.s3.us-west-2.amazonaws.com   # USGS Astrogeology, public
ROOT=$(cd "$(dirname "$0")/../.." && pwd)

MAPS=(
  mosaic/Mercury_MESSENGER_MDIS_Basemap_MD3Color_Mosaic_Global_665m.tif
  wms_basemaps/Mercury/Messenger/Mercury_Messenger_USGS_DEM_Global_665m_v2_32bit_clon0.tif
  mosaic/Venus_Magellan_C3-MDIR_Colorized_Global_Mosaic_4641m.tif
  mosaic/Moon_Kaguya_LALT_DEM_global_1895m.cub
  mosaic/Apollo17/APOLLO17_DTM_150CM.TIFF
  mosaic/mars2020_trn/HiRISE/DTM_MOLAtopography_DeltaGeoid_Jezero_C_Edited_affine_1m_Eqc_latTs0_lon0.tif
  mosaic/mars2020_trn/CTX/ScienceInvestigationMaps_JPL/M20_JezeroCrater_CTXDEM_20m.tif
  mosaic/Phobos_Viking_Mosaic_40ppd_DLRcontrol.tif
  mosaic/Phobos_ME_HRSC_DEM_Global_2ppd.tif
  wms_basemaps/Deimos/deimoscyl4.jpg
  wms_basemaps/Jupiter/Jupiter/originals/jupiter_from_cassini.tif
  mosaic/Io_GalileoSSI-Voyager_Global_Mosaic_ClrMerge_1km.tif
  mosaic/Europa_Voyager_GalileoSSI_global_mosaic_500m.tif
  mosaic/Ganymede_Voyager_GalileoSSI_Global_ClrMosaic_1435m.tif
  mosaic/Callisto_Voyager_GalileoSSI_global_mosaic_1km.tif
  mosaic/Titan_ISS_P19658_Mosaic_Global_4km.tif
  mosaic/Enceladus_Cassini_ISS_Global_Mosaic_100m_HPF.tif
  mosaic/Triton_Voyager2_ClrMosaic_GlobalFill_600m.tif
  mosaic/Pluto_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif
  mosaic/Pluto_NewHorizons_Global_DEM_300m_Jul2017_16bit.tif
  mosaic/Charon_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif
  mosaic/Charon_NewHorizons_Global_DEM_300m_Jul2017_16bit.tif
)

for path in "${MAPS[@]}"; do
  [[ $path == *"$FILTER"* ]] || continue
  file=$RAW/$(basename "$path")
  if [[ -s $file ]]; then echo "have  $(basename "$path")"; continue; fi
  echo "fetch $(basename "$path")"
  curl --fail --silent --show-error --location --retry 4 --continue-at - --output "$file.part" "$BUCKET/$path"
  mv "$file.part" "$file"
done

# Earth, stars and the sky come from npm packages with open licences.
if [[ -z $FILTER || packages == *"$FILTER"* ]]; then
  work=$RAW/packages && mkdir -p "$work" "$RAW/sky" && cd "$work"
  for name in three-globe@2.45.7 cesium@1.148.1 d3-celestial@0.7.35; do
    folder=${name%@*}
    [[ -d $folder ]] && continue
    tarball=$(npm pack "$name" --silent | tail -1)
    mkdir "$folder" && tar xzf "$tarball" -C "$folder" --strip-components=1 && rm "$tarball"
  done
  cp d3-celestial/data/stars.8.json "$RAW/"
  cp cesium/Source/Assets/Textures/SkyBox/tycho2t3_80_*.jpg "$RAW/sky/"

  fonts=$ROOT/public/fonts && mkdir -p "$fonts" fonts && cd fonts
  while read -r name file target; do
    folder=font${name//[\/@]/_}
    if [[ ! -d $folder ]]; then
      tarball=$(npm pack "$name" --silent | tail -1)
      mkdir "$folder" && tar xzf "$tarball" -C "$folder" --strip-components=1 && rm "$tarball"
    fi
    cp "$folder/files/$file" "$fonts/$target"
  done <<'LIST'
@fontsource/b612@5.3.1 b612-latin-400-normal.woff2 b612-400.woff2
@fontsource/b612@5.3.1 b612-latin-700-normal.woff2 b612-700.woff2
@fontsource/b612-mono@5.3.1 b612-mono-latin-400-normal.woff2 b612-mono-400.woff2
@fontsource-variable/archivo@5.3.1 archivo-latin-wdth-normal.woff2 archivo-var.woff2
@fontsource-variable/atkinson-hyperlegible-next@5.3.1 atkinson-hyperlegible-next-latin-wght-normal.woff2 atkinson-next-var.woff2
@fontsource/opendyslexic@5.3.1 opendyslexic-latin-400-normal.woff2 opendyslexic-400.woff2
@fontsource/opendyslexic@5.3.1 opendyslexic-latin-700-normal.woff2 opendyslexic-700.woff2
LIST
fi

echo "Ready in $RAW. Next: SPACEMAN_RAW=$RAW python tools/assets/fetch_moon.py"
