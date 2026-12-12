param(
    [ValidatePattern('^\d{3}$')]
    [string]$Semester = '402',
    [string]$SourceFolder
)

$ErrorActionPreference = 'Stop'
if (-not $SourceFolder) {
    if (-not $env:RXFLOW_STUDY_LIBRARY) { throw 'Pass -SourceFolder or set RXFLOW_STUDY_LIBRARY.' }
    $SourceFolder = Join-Path $env:RXFLOW_STUDY_LIBRARY "$Semester/lectures"
}
$projectFolder = Split-Path -Parent $PSScriptRoot
$semesterFolder = Join-Path $projectFolder "content/$Semester"
$outputFolder = Join-Path $semesterFolder 'lectures'
$catalogScript = Get-Content -Raw -Encoding utf8 -LiteralPath (Join-Path $semesterFolder 'catalog.js')
$catalog = ($catalogScript -replace '^window\.libraryCatalog = ', '' -replace ';\s*$', '') | ConvertFrom-Json
$utf8 = [System.Text.UTF8Encoding]::new($false)
$sourceAssets = Join-Path (Split-Path -Parent $SourceFolder) 'assets'
$localAssets = Join-Path $semesterFolder 'assets'
$copiedAssets = [System.Collections.Generic.HashSet[string]]::new()

function Copy-FigureAsset($assetPath) {
    if (-not $assetPath) { return $null }
    if ($assetPath -notmatch "^/data/study-library/$Semester/assets/([a-f0-9]+\.(webp|png|jpe?g))$") {
        throw "Unexpected figure path: $assetPath"
    }
    $fileName = $Matches[1]
    if ($copiedAssets.Add($fileName)) {
        [void][System.IO.Directory]::CreateDirectory($localAssets)
        Copy-Item -LiteralPath (Join-Path $sourceAssets $fileName) -Destination (Join-Path $localAssets $fileName)
    }
    return "content/$Semester/assets/$fileName"
}

[void][System.IO.Directory]::CreateDirectory($outputFolder)
$generated = 0
$preserved = 0
foreach ($entry in $catalog.lectures) {
    if ($entry.id -notmatch '^[a-z0-9-]+$') { throw "Invalid lecture ID: $($entry.id)" }
    $sourcePath = Join-Path $SourceFolder $entry.file
    $outputFile = Join-Path $outputFolder "$($entry.id).js"
    if (-not (Test-Path -LiteralPath $sourcePath -PathType Leaf) -and
        (Test-Path -LiteralPath $outputFile -PathType Leaf)) {
        $preserved++
        continue
    }
    $lecture = Get-Content -Raw -Encoding utf8 -LiteralPath $sourcePath | ConvertFrom-Json
    if ($lecture.id -ne $entry.id) {
        throw "Unexpected lecture ID in $sourcePath"
    }

    $blocks = foreach ($block in $lecture.blocks) {
        # Keep page and slide citations while omitting private source references.
        if ($block.type -eq 'citation' -and $block.role -eq 'front-matter') {
            continue
        }
        if ($block.type -eq 'figure') {
            if ($block.assetStatus -ne 'available') {
                @{ type = 'paragraph'; text = "Figure unavailable: $($block.caption)" }
                continue
            }
            @{
                type = 'figure'
                caption = $block.caption
                alt = $block.alt
                width = $block.width
                height = $block.height
                assetPath = Copy-FigureAsset $block.assetPath
                detailAssetPath = Copy-FigureAsset $block.detailAssetPath
                credit = $block.credit
                creditUrl = $block.creditUrl
            }
            continue
        }
        # Every field the lecture page renders has to survive this projection, or a
        # re-run would drop nested lists, expandable blocks, callout variants and
        # figure credits from pages that already have them. A block of type
        # "source" carries extraction provenance (warnings, page and slide
        # references); the lecture page keeps it out of the reading and shows it
        # in the source note, so its text, title and items must survive here too.
        $block | Select-Object type, level, text, items, ordered, itemNumbers, columns, rows, layout, nested, variant, title, summary, credit, creditUrl
    }

    $data = @{
        id = $lecture.id
        contentWarnings = @($lecture.contentWarnings | Where-Object { $_ })
        blocks = @($blocks)
    }
    $json = $data | ConvertTo-Json -Depth 12 -Compress
    [System.IO.File]::WriteAllText($outputFile, "window.lectureData = $json;`n", $utf8)
    $generated++
}

Write-Output "Generated $generated lecture files. Preserved $preserved bundled lectures without source files."
Write-Output "Copied $($copiedAssets.Count) referenced figure files."
