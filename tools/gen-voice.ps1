# Generates the station voice clips with the Windows speech voices (SAPI).
# Usage:  powershell -ExecutionPolicy Bypass -File tools\gen-voice.ps1 <outDir>
# Then:   node tools\pack-voice.js <outDir>    (writes js\voice-data.js)
param([Parameter(Mandatory = $true)][string]$OutDir)

Add-Type -AssemblyName System.Speech
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer

$digits = @('zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine')

# Voice "z" = Lidia, the reader of the Kolybel station (Microsoft Zira).
# Voice "d" = the Directorate's man (Microsoft David).
$voices = @(
  @{ prefix = 'z'; name = 'Microsoft Zira Desktop'; pitch = '-12%'; rate = '-18%';
     lines = [ordered]@{ 'groups' = 'Groups.'; 'end' = 'End.'; 'goodnight' = 'Good night.';
                         'thankyou' = 'Thank you for listening.'; 'goodbye' = 'Goodbye.' } },
  @{ prefix = 'd'; name = 'Microsoft David Desktop'; pitch = '-14%'; rate = '-12%';
     lines = [ordered]@{ 'attention' = 'Attention.'; 'groups' = 'Groups.'; 'end' = 'End.'; 'wakeup' = 'Wake up.';
                         'nomsg' = 'There are no messages for you tonight.';
                         'onemsg' = 'There is one message for you tonight.';
                         'thankyou' = 'Thank you for listening.'; 'goodbye' = 'Goodbye.' } }
)

function Say($voice, $text, $file) {
  $ssml = "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'>" +
          "<voice name='$($voice.name)'><prosody pitch='$($voice.pitch)' rate='$($voice.rate)'>$text</prosody></voice></speak>"
  $synth.SetOutputToWaveFile($file, $fmt)
  $synth.SpeakSsml($ssml)
  $synth.SetOutputToNull()
}

foreach ($v in $voices) {
  for ($i = 0; $i -lt 10; $i++) { Say $v $digits[$i] (Join-Path $OutDir "$($v.prefix)$i.wav") }
  foreach ($k in $v.lines.Keys) { Say $v $v.lines[$k] (Join-Path $OutDir "$($v.prefix)_$k.wav") }
}
$synth.Dispose()
Write-Output "Wrote clips to $OutDir"
