!macro NSIS_HOOK_POSTINSTALL
  FileOpen $0 "$INSTDIR\.actrl-install-root" w
  FileWrite $0 "${PRODUCTNAME}"
  FileClose $0
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ${If} $DeleteAppDataCheckboxState = 1
  ${AndIf} $UpdateMode <> 1
    MessageBox MB_ICONEXCLAMATION|MB_YESNO|MB_DEFBUTTON2 "将删除本机保存的应用数据，包括：$\r$\n$INSTDIR\data$\r$\n此操作不可恢复。是否继续删除？" IDYES delete_selected_app_data IDNO keep_selected_app_data

    keep_selected_app_data:
      StrCpy $DeleteAppDataCheckboxState 0
      Goto app_data_delete_decision_done

    delete_selected_app_data:

    app_data_delete_decision_done:
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $DeleteAppDataCheckboxState = 1
  ${AndIf} $UpdateMode <> 1
  ${AndIf} $INSTDIR != ""
  ${AndIf} ${FileExists} "$INSTDIR\.actrl-install-root"
    RMDir /r "$INSTDIR\data"
    Delete "$INSTDIR\.actrl-install-root"
    RMDir "$INSTDIR"
  ${EndIf}
!macroend
