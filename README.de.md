# A-Ctrl

[English](./README.md) | [中文](./README.zh.md) | Deutsch

## Einführung

A-Ctrl ist ein lokales Desktop-Archiv für kreative Projekte. Es speichert Materialien, Eingaben, Ausgaben, Quelllinks, generierte Ergebnisse und Projektfelder, damit Arbeitsabläufe reproduzierbar bleiben und Ergebnisse aus verschiedenen Plattformen zusammengehalten werden. Windows-Installationspakete sind unter [GitHub Releases](https://github.com/J-ShuJie/A-Ctrl/releases) verfügbar.

A-Ctrl befindet sich weiterhin in aktiver Entwicklung. Teile der UI, Designpakete und Arbeitsabläufe können sich zwischen Versionen ändern. Feedback, Fehlerberichte und Funktionsvorschläge sind über GitHub Issues willkommen.

Das README wird derzeit auf Englisch, Chinesisch und Deutsch gepflegt. Die App bietet Sprachoptionen für Chinesisch, Englisch, Deutsch, Spanisch, Portugiesisch und Französisch.

A-Ctrl bringt verstreute Dateien und Aufzeichnungen in eine strukturierte GUI-Arbeitsumgebung, damit kreative Daten leichter durchsucht, gepflegt, exportiert und verschoben werden können.

![A-Ctrl Hauptansicht](./assets/readme/main-de-default.png)

## Inhalt

- [Neueste Änderungen](#neueste-änderungen)
- [Download und Start](#download-und-start)
- [Was A-Ctrl kann](#was-a-ctrl-kann)
- [UI Darstellung](#ui-darstellung)
- [Changelog](#changelog)
- [Lizenz](#lizenz)

## Neueste Änderungen

**0.1.1 - 2026-06-28**

- Öffentliches README, Screenshots, Download-Pfad und Quellcode-Startanleitung wurden aktualisiert.
- Die zuvor angekündigte Q-style assistant Richtung wurde aus dem aktuellen öffentlichen Release-Umfang entfernt.

Die release-orientierte Änderungshistorie steht in [CHANGELOG.md](./CHANGELOG.md).
## Download und Start

### Nutzer

Laden Sie das Windows-Installationspaket unter [GitHub Releases](https://github.com/J-ShuJie/A-Ctrl/releases) herunter.

### Entwickler

Node.js, Rust und eine Tauri-2-Entwicklungsumgebung werden benötigt.

```bash
cd tauri-app
npm install
npm run start
```

## Was A-Ctrl kann

### Einsatzbereiche

- Eingaben und Ergebnisse aus KI-Generierung, visuellem Design, Textarbeit und Recherche in Projekten sammeln.
- Referenzbilder, Entwürfe, fertige Dateien, Quelllinks, JSON-Daten und geteilte Links in einem Projekt aufbewahren.
- Designideen, Textmaterial, Quellenhinweise und Projekte mit mehreren Einträgen organisieren.
- Kreative Arbeiten langfristig speichern, suchen, filtern, exportieren und übertragen.

### Hauptfunktionen

- Kreative Daten nach Projekten, Ordnern und Sammlungen organisieren.
- Projektdetails, benutzerdefinierte Felder, Eingabedateien, Ergebnisdateien und zugehörige Ressourcen speichern.
- Ausgewählte JSON-Dateien, ausgewählte Plattform-Share-Links, lokale Dateien und dedizierte `.actrl`-Pakete importieren.
- Originale strukturierte Dateien, verlustfreie zip-Pakete und weitere Projektausgaben exportieren.
- Suchen, filtern, Duplikate erkennen, Asset-Wiederverwendung analysieren und Ansichten vergleichen.
- Manuelle Projektschemata für wiederkehrende Arbeitsabläufe erstellen.
- UI-Designpakete wechseln und eigene Designpakete erstellen.

## UI Darstellung

A-Ctrl enthält derzeit drei integrierte UI-Darstellungen:

<table>
  <tr>
    <th>Default</th>
    <th>Legacy Warm</th>
    <th>Hard Yellow</th>
  </tr>
  <tr>
    <td>Angepasst</td>
    <td>Angepasst</td>
    <td>In Entwicklung, noch nicht fertig</td>
  </tr>
  <tr>
    <td><img src="./assets/readme/main-en-default.png" alt="Default Hauptansicht" width="320"></td>
    <td><img src="./assets/readme/main-legacy-warm.png" alt="Legacy Warm Hauptansicht" width="320"></td>
    <td><img src="./assets/readme/main-hard-yellow.png" alt="Hard Yellow Hauptansicht" width="320"></td>
  </tr>
  <tr>
    <td><img src="./assets/readme/detail-default.png" alt="Default Projektdetailansicht" width="320"></td>
    <td><img src="./assets/readme/detail-legacy-warm.png" alt="Legacy Warm Projektdetailansicht" width="320"></td>
    <td><img src="./assets/readme/detail-hard-yellow.png" alt="Hard Yellow Projektdetailansicht" width="320"></td>
  </tr>
</table>

## Changelog

Siehe [CHANGELOG.md](./CHANGELOG.md) und [GitHub Releases](https://github.com/J-ShuJie/A-Ctrl/releases).

## Lizenz

Dieses Projekt steht unter der MIT License.
