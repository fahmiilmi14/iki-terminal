Menurutku project ini punya potensi jadi **flagship portfolio**. Jangan buat sekadar "terminal yang bisa menjalankan command", tapi buat seolah-olah pengguna sedang menggunakan **cloud operating system** di browser.

Aku sudah menyusun PRD yang bisa langsung diberikan ke Claude Code, Cursor, atau Lovable untuk dibangun.

---

# PRD

# IKI Terminal

### Version 1.0

---

# 1. Overview

IKI Terminal adalah aplikasi web berbasis terminal yang mensimulasikan pengalaman menggunakan sistem operasi Linux modern secara langsung di browser.

Seluruh interaksi dilakukan melalui command line tanpa menggunakan tombol maupun sidebar.

Data pengguna disimpan secara realtime menggunakan Firebase sehingga dapat diakses dari perangkat mana pun.

IKI Terminal bukan hanya aplikasi To-Do, tetapi merupakan Personal Productivity Operating System yang memiliki command untuk mengelola task, notes, project, calendar, shortcut, AI, hingga integrasi cloud.

---

# 2. Goals

## Primary Goal

Menciptakan pengalaman menggunakan terminal Linux modern yang berjalan di browser dengan kemampuan produktivitas sehari-hari.

## Secondary Goal

Menjadi portfolio project yang menunjukkan kemampuan dalam:

* React
* Firebase
* Authentication
* Firestore
* Command Parser
* State Management
* UI Engineering
* System Design

---

# 3. Tech Stack

Frontend

* React
* Vite
* CSS
* Framer Motion

Backend

Firebase

* Authentication
* Firestore
* Hosting
* Analytics

API

* OpenWeather
* Gemini AI (future)

---

# 4. Design Philosophy

UI harus terasa seperti terminal sungguhan.

Tidak ada card.

Tidak ada sidebar.

Tidak ada navbar.

Tidak ada floating button.

Semua interaksi dilakukan menggunakan keyboard.

Mouse hanya digunakan untuk copy text.

---

# 5. Startup Experience

Saat website dibuka

```text
██████╗ ██╗  ██╗██╗
██╔══██╗██║ ██╔╝██║
██████╔╝█████╔╝ ██║
██╔══██╗██╔═██╗ ██║
██║  ██║██║  ██╗██║
╚═╝  ╚═╝╚═╝  ╚═╝╚═╝

IKI TERMINAL

Initializing Cloud...

Loading Firebase...

Authenticating...

Ready.
```

Loading maksimal 2 detik.

---

# 6. Dashboard

Setelah login

```text
────────────────────────────────────────────────────────────

         ██╗██╗  ██╗██╗
         ██║██║ ██╔╝██║
         ██║█████╔╝ ██║
         ██║██╔═██╗ ██║
         ██║██║  ██╗██║
         ╚═╝╚═╝  ╚═╝╚═╝

        Monday, 11 July 2026
          09:41:25 WIB

Cloud Connected ✓

Type help to begin

────────────────────────────────────────────────────────────

fahmi@iki:~$
```

---

# 7. Live Status Bar

Paling atas halaman

```text
────────────────────────────────────────────────────────────

IKI TERMINAL

Cloud ✓

Online ✓

Theme Matrix

11 Jul 2026

09:41:12 WIB

────────────────────────────────────────────────────────────
```

Update realtime setiap detik.

---

# 8. ASCII Clock

Command

```bash
clock
```

Output

```text
 ██████╗
██╔═████╗
██║██╔██║
████╔╝██║
╚██████╔╝
 ╚═════╝

09:41:11
```

Jam otomatis berubah setiap detik.

---

# 9. Prompt

Guest

```bash
guest@iki:~$
```

Login

```bash
fahmi@iki:~$
```

Folder

```bash
fahmi@iki:/projects$
```

---

# 10. Core Commands

## General

```
help

about

version

clear

date

time

history

whoami

neofetch

dashboard

stats

quote
```

---

## Authentication

```
register

login

logout

session
```

---

## Task

```
addtask

tasks

done

delete

edit

clearcompleted
```

---

## Notes

```
note add

note list

note delete

note edit
```

---

## Project

```
project add

project list

project open

project delete
```

---

## Calendar

```
calendar

agenda

event add

event delete
```

---

## Weather

```
weather

forecast
```

---

## Shortcuts

```
goto github

goto gmail

goto youtube

goto linkedin
```

---

## Utilities

```
echo

calc

uuid

random

password

base64

qr

timer

countdown
```

---

## Terminal

```
pwd

ls

cd

mkdir

touch

cat

tree
```

Sebagian bersifat virtual.

---

# 11. Neofetch

Command

```
neofetch
```

Output

```
OS

IKI Terminal

Version

1.0

Browser

Chrome

Firebase

Connected

Tasks

12

Projects

5

Notes

17

Cloud

Online

User

Fahmi
```

---

# 12. Dashboard Command

```
dashboard
```

Output

```
Today's Summary

Tasks

8

Completed

3

Projects

5

Notes

21

Storage

2MB

Cloud

Connected

Weather

29°C

Upcoming

Meeting 13:00
```

---

# 13. Firebase Collections

## users

```
uid

username

email

theme

timezone

createdAt
```

---

## tasks

```
taskId

uid

title

completed

deadline

priority

createdAt
```

---

## notes

```
noteId

uid

title

content

createdAt
```

---

## projects

```
projectId

uid

name

url

description

createdAt
```

---

## events

```
eventId

uid

title

date

time
```

---

## history

```
historyId

uid

command

timestamp
```

---

## settings

```
uid

theme

font

clockFormat

asciiStyle
```

---

# 14. Folder Structure

```
/
home
    tasks
    notes
    projects
    downloads

/settings

/about
```

Virtual saja.

---

# 15. Theme System

```
theme matrix

theme ubuntu

theme powershell

theme hacker

theme catppuccin

theme dracula
```

Semua tersimpan di Firestore.

---

# 16. Keyboard Shortcut

```
↑

History sebelumnya

↓

History berikutnya

Tab

Autocomplete

Ctrl+C

Cancel command

Ctrl+L

Clear

Ctrl+K

Command Palette

Ctrl+/

Focus Terminal
```

---

# 17. Offline Mode

Jika internet terputus

```
Cloud Offline

Changes queued...

Waiting for reconnect...
```

Saat kembali online

```
Syncing...

Tasks ✓

Projects ✓

Notes ✓

Done.
```

---

# 18. Notification

```
notifications
```

Output

```
Task "Belajar React"

due tomorrow

Cloud synchronized

2 minutes ago
```

---

# 19. AI Command (Future)

```
ai

summarize

translate

roadmap

generate

explain

email
```

Menggunakan Gemini.

---

# 20. Error Handling

Unknown command

```
Command not found.

Type help.
```

Missing parameter

```
Missing argument.

Example:

weather surabaya
```

Permission

```
Please login first.
```

---

# 21. Security

Semua koleksi Firestore menggunakan UID.

User hanya dapat mengakses dokumennya sendiri.

Tidak boleh ada data publik.

---

# 22. Milestone Development

### Phase 1

* Terminal UI
* Prompt
* Cursor
* Command parser
* Help
* Clear
* History
* Live clock

### Phase 2

* Firebase Auth
* Register
* Login
* Logout
* Session

### Phase 3

* Firestore
* Tasks
* Notes
* Projects
* Events
* History

### Phase 4

* Virtual file system
* Dashboard
* Neofetch
* Weather
* Theme

### Phase 5

* Offline mode
* AI command
* Plugin system
* PWA
* Mobile optimization

---

# 23. Future Roadmap (v2.0)

* Plugin Marketplace (`install <plugin>`)
* GitHub Integration (`git clone`, `repos`)
* Google Calendar Sync
* Google Drive Integration
* Spotify Control (`music play`)
* File Upload & Download
* Virtual Shell Script (`run script.iki`)
* Multi-tab Terminal
* Terminal Collaboration (shared session)
* End-to-end encrypted notes
* Command alias (`alias ll="tasks"`)
* Package manager (`iki install weather-plugin`)
* Startup config (`~/.ikirc`) untuk mengatur tema, startup command, timezone, dan banner
* Realtime multiplayer terminal (berbagi sesi dengan pengguna lain)
* AI Copilot yang dapat membantu menulis command dan mengelola data melalui bahasa alami

Dengan ruang lingkup seperti ini, **IKI Terminal** tidak lagi sekadar aplikasi terminal, tetapi sebuah **Cloud Productivity Operating System** yang seluruh interaksinya dilakukan melalui command line dan tersinkronisasi menggunakan Firebase. Ini akan menjadi proyek portofolio yang sangat kuat karena menggabungkan UI terminal yang autentik, arsitektur command-based, autentikasi, database realtime, dan pengalaman pengguna yang unik.
