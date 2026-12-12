; Add an Open With candidate for this user. Do not write the extension's default value or UserChoice.
!define JSONL_STUDIO_PROGID "org.jsonlstudio.reader.Document"
!macro customInstall
  WriteRegStr HKCU "Software\Classes\${JSONL_STUDIO_PROGID}" "" "JSONL Studio document"
  WriteRegStr HKCU "Software\Classes\${JSONL_STUDIO_PROGID}\shell\open\command" "" '$\"$INSTDIR\${APP_EXECUTABLE_FILENAME}$\" -- $\"%1$\"'
  WriteRegStr HKCU "Software\Classes\${JSONL_STUDIO_PROGID}\shell\open" "MultiSelectModel" "Single"
  WriteRegStr HKCU "Software\Classes\.json\OpenWithProgids" "${JSONL_STUDIO_PROGID}" ""
  WriteRegStr HKCU "Software\Classes\.jsonl\OpenWithProgids" "${JSONL_STUDIO_PROGID}" ""
  WriteRegStr HKCU "Software\Classes\.ndjson\OpenWithProgids" "${JSONL_STUDIO_PROGID}" ""
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
!macro customUnInstall
  DeleteRegValue HKCU "Software\Classes\.json\OpenWithProgids" "${JSONL_STUDIO_PROGID}"
  DeleteRegValue HKCU "Software\Classes\.jsonl\OpenWithProgids" "${JSONL_STUDIO_PROGID}"
  DeleteRegValue HKCU "Software\Classes\.ndjson\OpenWithProgids" "${JSONL_STUDIO_PROGID}"
  DeleteRegKey HKCU "Software\Classes\${JSONL_STUDIO_PROGID}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
