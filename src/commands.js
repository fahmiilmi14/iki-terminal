// IKI Terminal Commands Processor
import * as db from './firebase';
import { 
  renderAsciiTable, 
  renderAsciiCalendar, 
  generateAsciiQrCode, 
  renderAsciiTree,
  getAsciiClock 
} from './utils';

// Helper to parse arguments, preserving quoted strings
export function parseArgs(argString) {
  const args = [];
  let current = '';
  let inQuotes = false;
  let quoteChar = null;

  for (let i = 0; i < argString.length; i++) {
    const char = argString[i];

    if ((char === '"' || char === "'") && (i === 0 || argString[i - 1] !== '\\')) {
      if (inQuotes && char === quoteChar) {
        inQuotes = false;
        quoteChar = null;
      } else if (!inQuotes) {
        inQuotes = true;
        quoteChar = char;
      } else {
        current += char;
      }
    } else if (char === ' ' && !inQuotes) {
      if (current) {
        args.push(current);
        current = '';
      }
    } else {
      current += char;
    }
  }

  if (current) {
    args.push(current);
  }

  return args;
}

// Geocoding + Weather API Helper (Open-Meteo)
async function fetchWeather(city) {
  try {
    // 1. Geocode city name to lat/lon
    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;
    const geoRes = await fetch(geoUrl);
    const geoData = await geoRes.json();
    
    if (!geoData.results || geoData.results.length === 0) {
      throw new Error(`City "${city}" not found.`);
    }
    
    const { latitude, longitude, name, country } = geoData.results[0];
    
    // 2. Fetch current weather
    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&timezone=auto`;
    const weatherRes = await fetch(weatherUrl);
    const weatherData = await weatherRes.json();
    
    if (!weatherData.current) {
      throw new Error('Weather data not available.');
    }
    
    const cur = weatherData.current;
    
    // Weather code mapping
    const getCodeDesc = (code) => {
      const codes = {
        0: 'Clear sky',
        1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
        45: 'Fog', 48: 'Depositing rime fog',
        51: 'Light drizzle', 53: 'Moderate drizzle', 55: 'Dense drizzle',
        61: 'Slight rain', 63: 'Moderate rain', 65: 'Heavy rain',
        71: 'Slight snow fall', 73: 'Moderate snow fall', 75: 'Heavy snow fall',
        77: 'Snow grains',
        80: 'Slight rain showers', 81: 'Moderate rain showers', 82: 'Violent rain showers',
        85: 'Slight snow showers', 86: 'Heavy snow showers',
        95: 'Thunderstorm', 96: 'Thunderstorm with slight hail', 99: 'Thunderstorm with heavy hail'
      };
      return codes[code] || 'Unknown Weather';
    };
    
    return {
      cityName: name,
      country,
      temp: Math.round(cur.temperature_2m),
      humidity: cur.relative_humidity_2m,
      feelsLike: Math.round(cur.apparent_temperature),
      wind: cur.wind_speed_10m,
      description: getCodeDesc(cur.weather_code)
    };
  } catch (error) {
    return { error: error.message };
  }
}

// Gemini AI API Helper
async function callGemini(prompt, apiKey) {
  if (!apiKey) {
    return { error: 'Gemini API Key is not set. Use "ai key <your_key>" to set it.' };
  }
  
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }]
      })
    });
    
    if (!res.ok) {
      const errData = await res.json();
      throw new Error(errData.error?.message || 'API Request failed');
    }
    
    const data = await res.json();
    return { text: data.candidates[0].content.parts[0].text };
  } catch (error) {
    return { error: error.message };
  }
}

// Commands registry
export const commands = {
  // === GENERAL ===
  help: {
    description: 'Menampilkan daftar perintah yang tersedia',
    run: (args, ctx) => {
      ctx.addOutputLine('IKI Terminal - Productivity OS Help Menu', 'text-success text-bold');
      ctx.addOutputLine('=========================================', 'text-dim');
      ctx.addOutputLine('Format penggunaan: perintah <argumen_wajib> [argumen_opsional]\n', 'text-dim');
      
      const cmdSyntax = {
        'help': 'help',
        'about': 'about',
        'version': 'version',
        'clear': 'clear',
        'whoami': 'whoami',
        'neofetch': 'neofetch',
        'dashboard': 'dashboard',
        'stats': 'stats',
        'quote': 'quote',
        'notifications': 'notifications',
        'theme': 'theme [matrix|ubuntu|powershell|hacker|catppuccin|dracula]',
        
        'register': 'register <email> <password>',
        'login': 'login <email> <password>',
        'logout': 'logout',
        'session': 'session',
        
        'tasks': 'tasks',
        'addtask': 'addtask <judul> [--priority high|medium|low] [--deadline YYYY-MM-DD]',
        'done': 'done <no_index>',
        'edit': 'edit <no_index> <judul_baru>',
        'delete': 'delete <no_index>',
        'clearcompleted': 'clearcompleted',
        
        'note list': 'note list',
        'note add': 'note add <judul> <konten>',
        'note edit': 'note edit <no_index>',
        'note delete': 'note delete <no_index>',
        
        'project list': 'project list',
        'project add': 'project add <nama> <url> [deskripsi]',
        'project open': 'project open <no_index>',
        'project delete': 'project delete <no_index>',
        
        'calendar': 'calendar [bulan 1-12] [tahun]',
        'agenda': 'agenda',
        'event add': 'event add <judul> <YYYY-MM-DD> <HH:MM>',
        'event delete': 'event delete <no_index>',
        
        'weather': 'weather <nama_kota>',
        'forecast': 'forecast <nama_kota>',
        'ai': 'ai [ask <pertanyaan> | key <gemini_key> | summarize | translate <teks> | roadmap <topik>]',
        
        'pwd': 'pwd',
        'ls': 'ls [direktori]',
        'cd': 'cd <direktori|..|~>',
        'mkdir': 'mkdir <nama_folder>',
        'touch': 'touch <nama_file>',
        'cat': 'cat <nama_file>',
        'tree': 'tree',
        
        'echo': 'echo <teks>',
        'calc': 'calc <ekspresi_matematika>',
        'uuid': 'uuid',
        'random': 'random <min> <max>',
        'password': 'password [panjang_karakter]',
        'base64': 'base64 [encode|decode] <teks>',
        'qr': 'qr <teks>',
        'timer': 'timer <detik>',
        'countdown': 'countdown <YYYY-MM-DD>',
        'goto': 'goto [github|gmail|youtube|linkedin]'
      };

      const categories = {
        '1. General & System': ['help', 'about', 'version', 'clear', 'whoami', 'neofetch', 'dashboard', 'stats', 'quote', 'notifications', 'theme'],
        '2. Authentication': ['register', 'login', 'logout', 'session'],
        '3. Productivity Manager': ['tasks', 'addtask', 'done', 'edit', 'delete', 'clearcompleted'],
        '4. Notes Manager': ['note list', 'note add', 'note edit', 'note delete'],
        '5. Project Manager': ['project list', 'project add', 'project open', 'project delete'],
        '6. Calendar & Events': ['calendar', 'agenda', 'event add', 'event delete'],
        '7. Live API Utilities': ['weather', 'forecast', 'ai'],
        '8. Local File System': ['pwd', 'ls', 'cd', 'mkdir', 'touch', 'cat', 'tree'],
        '9. General Utilities': ['echo', 'calc', 'uuid', 'random', 'password', 'base64', 'qr', 'timer', 'countdown', 'goto']
      };

      for (const [catName, cmdList] of Object.entries(categories)) {
        ctx.addOutputLine(`\n${catName}:`, 'text-success');
        cmdList.forEach(cmd => {
          let desc = '';
          if (cmd.startsWith('note ')) {
            const sub = cmd.replace('note ', '');
            desc = sub === 'list' ? 'Menampilkan semua catatan' 
                 : sub === 'add' ? 'Menambahkan catatan baru' 
                 : sub === 'edit' ? 'Mengedit isi catatan' 
                 : 'Menghapus catatan';
          } else if (cmd.startsWith('project ')) {
            const sub = cmd.replace('project ', '');
            desc = sub === 'list' ? 'Menampilkan semua project' 
                 : sub === 'add' ? 'Menambahkan project baru' 
                 : sub === 'open' ? 'Membuka tautan project' 
                 : 'Menghapus project';
          } else if (cmd.startsWith('event ')) {
            const sub = cmd.replace('event ', '');
            desc = sub === 'add' ? 'Menambahkan agenda baru' : 'Menghapus agenda';
          } else if (commands[cmd]) {
            desc = commands[cmd].description;
          } else {
            desc = `Perintah terkait ${cmd}`;
          }
          const syntax = cmdSyntax[cmd] || cmd;
          ctx.addOutputLine(`  ${syntax.padEnd(45)} - ${desc}`);
        });
      }
      ctx.addOutputLine('\nType a command or press Ctrl+K to open the Command Palette.');
    }
  },
  
  about: {
    description: 'Informasi tentang IKI Terminal',
    run: (args, ctx) => {
      ctx.addOutputLine('██╗██╗  ██╗██╗', 'text-success');
      ctx.addOutputLine('██║██║ ██╔╝██║', 'text-success');
      ctx.addOutputLine('██║█████╔╝ ██║', 'text-success');
      ctx.addOutputLine('██║██╔═██╗ ██║', 'text-success');
      ctx.addOutputLine('██║██║  ██╗██║', 'text-success');
      ctx.addOutputLine('╚═╝╚═╝  ╚═╝╚═╝', 'text-success');
      ctx.addOutputLine('IKI Terminal v1.0', 'text-bold');
      ctx.addOutputLine('------------------------------------------------------------', 'text-dim');
      ctx.addOutputLine('IKI Terminal adalah Personal Productivity Operating System yang disimulasikan');
      ctx.addOutputLine('secara penuh di browser Anda. Semua manajemen tugas, catatan, proyek, dan');
      ctx.addOutputLine('kalender tersinkronisasi secara real-time ke Firebase (atau LocalStorage backup).');
      ctx.addOutputLine('\nDibuat dengan React + Vite + CSS Variables.');
    }
  },
  
  version: {
    description: 'Menampilkan versi sistem saat ini',
    run: (args, ctx) => {
      ctx.addOutputLine('IKI Terminal Kernel Version 1.0.0-release');
      ctx.addOutputLine('Build Date: Sat Jul 11 2026 10:00:00 GMT+0700');
    }
  },

  clear: {
    description: 'Membersihkan layar terminal',
    run: (args, ctx) => {
      ctx.clearOutput();
    }
  },

  whoami: {
    description: 'Menampilkan pengguna aktif saat ini',
    run: (args, ctx) => {
      if (ctx.currentUser) {
        ctx.addOutputLine(`${ctx.currentUser.displayName || ctx.currentUser.email} (uid: ${ctx.currentUser.uid})`, 'text-success');
      } else {
        ctx.addOutputLine('guest', 'text-dim');
      }
    }
  },

  neofetch: {
    description: 'Menampilkan informasi sistem dalam format visual',
    run: (args, ctx) => {
      const stats = ctx.dbStats || { tasks: 0, notes: 0, projects: 0 };
      const userStr = ctx.currentUser ? (ctx.currentUser.displayName || ctx.currentUser.email.split('@')[0]) : 'guest';
      const firebaseStatus = db.isFirebaseConfigured ? 'Connected (Remote)' : 'Connected (Local Backup)';
      const onlineStatus = ctx.isOnline ? 'Online ✓' : 'Offline (Sync Queued)';
      
      const logo = [
        '   ██████╗ ██╗  ██╗██╗',
        '   ██╔══██╗██║ ██╔╝██║',
        '   ██████╔╝█████╔╝ ██║',
        '   ██╔══██╗██╔═██╗ ██║',
        '   ██║  ██║██║  ██╗██║',
        '   ╚═╝  ╚═╝╚═╝  ╚═╝╚═╝'
      ];
      
      const info = [
        `\x1B[1m${userStr}\x1B[0m@\x1B[32miki\x1B[0m`,
        '-------------------------',
        `OS: IKI Terminal OS`,
        `Kernel: Web Browser Sim`,
        `Version: 1.0.0`,
        `Browser: ${navigator.userAgent.split(' ')[0]}`,
        `Firebase: ${firebaseStatus}`,
        `Network: ${onlineStatus}`,
        `Active Tasks: ${stats.tasks}`,
        `Projects Count: ${stats.projects}`,
        `Saved Notes: ${stats.notes}`,
        `Shell: custom-parser-js`
      ];

      // Print side by side
      const maxLength = Math.max(logo.length, info.length);
      for (let i = 0; i < maxLength; i++) {
        const logoPart = logo[i] || ' '.repeat(22);
        const infoPart = info[i] || '';
        ctx.addOutputLine(`${logoPart.padEnd(25)} ${infoPart}`);
      }
    }
  },

  dashboard: {
    description: 'Menampilkan ringkasan aktivitas hari ini',
    run: async (args, ctx) => {
      ctx.addOutputLine('Today\'s System Summary', 'text-success text-bold');
      ctx.addOutputLine('=========================================', 'text-dim');
      
      const stats = ctx.dbStats || { tasks: 0, completedTasks: 0, notes: 0, projects: 0 };
      
      ctx.addOutputLine(`Tasks Active : ${stats.tasks - stats.completedTasks}`);
      ctx.addOutputLine(`Tasks Done   : ${stats.completedTasks}`);
      ctx.addOutputLine(`Projects     : ${stats.projects}`);
      ctx.addOutputLine(`Notes        : ${stats.notes}`);
      ctx.addOutputLine(`Storage      : ${Math.round(JSON.stringify(localStorage).length / 1024)} KB used`);
      ctx.addOutputLine(`Cloud Status : ${db.isFirebaseConfigured ? 'Realtime Connected' : 'Local Sandbox Mode'}`);
      
      // Weather (default Surabaya or user location)
      ctx.addOutputLine('\nLoading live weather details...', 'text-dim');
      const w = await fetchWeather('Surabaya');
      if (w.error) {
        ctx.addOutputLine(`Weather      : Unavailable (${w.error})`, 'text-error');
      } else {
        ctx.addOutputLine(`Weather      : ${w.cityName}, ${w.temp}°C, ${w.description} (Feels like ${w.feelsLike}°C)`);
      }
      
      // Upcoming events
      const upcoming = ctx.upcomingEvents || [];
      ctx.addOutputLine('\nUpcoming Events:', 'text-success');
      if (upcoming.length === 0) {
        ctx.addOutputLine('  No events scheduled for today/tomorrow.');
      } else {
        upcoming.forEach(e => {
          ctx.addOutputLine(`  • [${e.date} ${e.time}] ${e.title}`);
        });
      }
    }
  },

  stats: {
    description: 'Analisis statistik data produktivitas',
    run: (args, ctx) => {
      const stats = ctx.dbStats || { tasks: 0, completedTasks: 0, notes: 0, projects: 0 };
      const completionRate = stats.tasks > 0 ? Math.round((stats.completedTasks / stats.tasks) * 100) : 0;
      
      ctx.addOutputLine('Productivity Stat Analytics', 'text-success text-bold');
      ctx.addOutputLine('=========================================', 'text-dim');
      
      const headers = ['Metric', 'Value', 'Visualization'];
      const bar = '='.repeat(Math.round(completionRate / 10)) + '-'.repeat(10 - Math.round(completionRate / 10));
      
      const rows = [
        ['Total Tasks Logged', stats.tasks, ''],
        ['Completed Tasks', stats.completedTasks, `[${bar}] ${completionRate}%`],
        ['Active Catatan/Notes', stats.notes, ''],
        ['Active Proyek/Projects', stats.projects, '']
      ];
      
      ctx.addOutputLine(renderAsciiTable(headers, rows));
    }
  },

  quote: {
    description: 'Menampilkan kutipan motivasi pemrograman secara acak',
    run: (args, ctx) => {
      const quotes = [
        "First, solve the problem. Then, write the code. - John Johnson",
        "Experience is the name everyone gives to their mistakes. - Oscar Wilde",
        "In order to be irreplaceable one must always be different. - Coco Chanel",
        "Java is to JavaScript what car is to Carpet. - Chris Heilmann",
        "Knowledge is power. - Francis Bacon",
        "Make it work, make it right, make it fast. - Kent Beck",
        "Code is like humor. When you have to explain it, it's bad. - Cory House",
        "Simplicity is the soul of efficiency. - Austin Freeman",
        "Before software can be reusable it first has to be usable. - Ralph Johnson",
        "Computers are good at following instructions, but not at reading your mind. - Donald Knuth"
      ];
      const randomQuote = quotes[Math.floor(Math.random() * quotes.length)];
      ctx.addOutputLine(`\n"${randomQuote}"\n`, 'text-accent text-bold');
    }
  },

  notifications: {
    description: 'Menampilkan log notifikasi sistem',
    run: (args, ctx) => {
      ctx.addOutputLine('System Notifications', 'text-success text-bold');
      ctx.addOutputLine('=========================================', 'text-dim');
      const list = ctx.notifications || [];
      if (list.length === 0) {
        ctx.addOutputLine('No recent system notifications.');
      } else {
        list.slice().reverse().forEach(n => {
          ctx.addOutputLine(`[${n.time}] ${n.message}`);
        });
      }
    }
  },

  theme: {
    description: 'Mengubah tema visual terminal [matrix|ubuntu|powershell|hacker|catppuccin|dracula]',
    run: async (args, ctx) => {
      if (args.length === 0) {
        ctx.addOutputLine('Daftar tema tersedia: matrix, ubuntu, powershell, hacker, catppuccin, dracula.');
        ctx.addOutputLine(`Tema aktif saat ini: ${ctx.theme}`, 'text-success');
        ctx.addOutputLine('Gunakan: theme <nama_tema>');
        return;
      }
      
      const validThemes = ['matrix', 'ubuntu', 'powershell', 'hacker', 'catppuccin', 'dracula'];
      const targetTheme = args[0].toLowerCase();
      
      if (!validThemes.includes(targetTheme)) {
        ctx.addOutputLine(`Error: Tema "${targetTheme}" tidak dikenali.`, 'text-error');
        return;
      }
      
      // Update local state
      ctx.setTheme(targetTheme);
      ctx.addOutputLine(`Mengubah tema ke "${targetTheme}"... Selesai.`, 'text-success');
      
      // Save setting to Firestore if logged in
      if (ctx.currentUser) {
        try {
          const docRef = db.doc(db.db, 'settings', ctx.currentUser.uid);
          await db.setDoc(docRef, {
            uid: ctx.currentUser.uid,
            theme: targetTheme,
            updatedAt: new Date().toISOString()
          }, { merge: true });
        } catch (e) {
          ctx.queueOfflineChange('settings', ctx.currentUser.uid, { theme: targetTheme });
        }
      }
    }
  },

  // === AUTHENTICATION ===
  register: {
    description: 'Mendaftarkan akun baru secara langsung atau interaktif',
    run: async (args, ctx) => {
      if (args.length >= 2) {
        const email = args[0];
        const password = args[1];
        ctx.addOutputLine(`Registering account for ${email}...`, 'text-dim');
        try {
          await db.createUserWithEmailAndPassword(db.auth, email, password);
          ctx.addOutputLine('Registration successful! Welcome to Cloud Connected Terminal.', 'text-success');
        } catch (err) {
          ctx.addOutputLine(`Error registering: ${err.message}`, 'text-error');
        }
      } else {
        // Trigger interactive registration
        ctx.addOutputLine('Entering Interactive Account Registration...');
        ctx.setInteractiveState({
          command: 'register',
          step: 0,
          data: {}
        });
        ctx.addOutputLine('Enter email address:');
      }
    }
  },

  login: {
    description: 'Masuk ke akun Anda secara langsung atau interaktif',
    run: async (args, ctx) => {
      if (ctx.currentUser) {
        ctx.addOutputLine(`You are already logged in as ${ctx.currentUser.email}. Please logout first.`, 'text-bold');
        return;
      }
      
      if (args.length >= 2) {
        const email = args[0];
        const password = args[1];
        ctx.addOutputLine(`Authenticating ${email}...`, 'text-dim');
        try {
          await db.signInWithEmailAndPassword(db.auth, email, password);
          ctx.addOutputLine('Login successful. Cloud connected.', 'text-success');
        } catch (err) {
          ctx.addOutputLine(`Login failed: ${err.message}`, 'text-error');
        }
      } else {
        ctx.addOutputLine('Entering Interactive Session Login...');
        ctx.setInteractiveState({
          command: 'login',
          step: 0,
          data: {}
        });
        ctx.addOutputLine('Enter email address:');
      }
    }
  },

  logout: {
    description: 'Keluar dari sesi akun saat ini',
    run: async (args, ctx) => {
      if (!ctx.currentUser) {
        ctx.addOutputLine('You are not logged in.');
        return;
      }
      try {
        await db.signOut(db.auth);
        ctx.addOutputLine('Logged out. Switched to guest mode.', 'text-success');
      } catch (err) {
        ctx.addOutputLine(`Logout error: ${err.message}`, 'text-error');
      }
    }
  },

  session: {
    description: 'Menampilkan detail sesi cloud Anda',
    run: (args, ctx) => {
      if (!ctx.currentUser) {
        ctx.addOutputLine('Active Session: GUEST', 'text-dim');
        ctx.addOutputLine('Cloud status  : Sandbox database. Logging in enables permanent Firestore syncing.');
      } else {
        ctx.addOutputLine('Active Session: AUTHENTICATED', 'text-success text-bold');
        ctx.addOutputLine(`User Email    : ${ctx.currentUser.email}`);
        ctx.addOutputLine(`Username      : ${ctx.currentUser.displayName || 'not_set'}`);
        ctx.addOutputLine(`User UID      : ${ctx.currentUser.uid}`);
        ctx.addOutputLine(`Cloud Sync    : ACTIVE ✓`);
      }
    }
  },

  // === TASKS MANAGEMENT ===
  addtask: {
    description: 'Menambahkan task baru. Gunakan: addtask <judul> [--priority high|medium|low] [--deadline YYYY-MM-DD]',
    run: async (args, ctx) => {
      if (!ctx.currentUser) {
        ctx.addOutputLine('Error: Please login first.', 'text-error');
        return;
      }

      if (args.length === 0) {
        // Interactive Task creation
        ctx.addOutputLine('Entering Interactive Task Builder...');
        ctx.setInteractiveState({
          command: 'addtask',
          step: 0,
          data: {}
        });
        ctx.addOutputLine('Enter task title:');
        return;
      }

      // Parse CLI args
      const title = args[0];
      let priority = 'medium';
      let deadline = '';

      for (let i = 1; i < args.length; i++) {
        if (args[i] === '--priority' && args[i+1]) {
          priority = args[i+1].toLowerCase();
          i++;
        } else if (args[i] === '--deadline' && args[i+1]) {
          deadline = args[i+1];
          i++;
        }
      }

      ctx.addOutputLine(`Creating task "${title}"...`, 'text-dim');
      
      const taskData = {
        uid: ctx.currentUser.uid,
        title,
        completed: false,
        priority,
        deadline,
        createdAt: new Date().toISOString()
      };

      try {
        const colRef = db.collection(db.db, 'tasks');
        const res = await db.addDoc(colRef, taskData);
        ctx.addOutputLine(`Task created successfully with ID: ${res.id}`, 'text-success');
      } catch (err) {
        ctx.queueOfflineChange('tasks', 'create', taskData);
        ctx.addOutputLine('Offline: Task queued for sync.', 'text-dim');
      }
    }
  },

  tasks: {
    description: 'Menampilkan daftar tugas aktif',
    run: (args, ctx) => {
      if (!ctx.currentUser) {
        ctx.addOutputLine('Error: Please login first.', 'text-error');
        return;
      }
      
      const allTasks = ctx.tasksList || [];
      if (allTasks.length === 0) {
        ctx.addOutputLine('No tasks found. Use "addtask" to add a new task.');
        return;
      }
      
      ctx.addOutputLine('User Tasks List', 'text-success text-bold');
      ctx.addOutputLine('=========================================', 'text-dim');
      
      const headers = ['Index', 'Task Title', 'Priority', 'Deadline', 'Status'];
      const rows = allTasks.map((t, idx) => [
        idx + 1,
        t.title,
        t.priority.toUpperCase(),
        t.deadline || '-',
        t.completed ? 'COMPLETED ✓' : 'PENDING'
      ]);
      
      ctx.addOutputLine(renderAsciiTable(headers, rows));
    }
  },

  done: {
    description: 'Menandai task selesai. Gunakan: done <no_index>',
    run: async (args, ctx) => {
      if (!ctx.currentUser) {
        ctx.addOutputLine('Error: Please login first.', 'text-error');
        return;
      }
      if (args.length === 0) {
        ctx.addOutputLine('Error: Missing task index argument. Usage: done <no_index>', 'text-error');
        return;
      }
      
      const allTasks = ctx.tasksList || [];
      const idx = parseInt(args[0], 10) - 1;
      
      if (isNaN(idx) || idx < 0 || idx >= allTasks.length) {
        ctx.addOutputLine('Error: Invalid task index.', 'text-error');
        return;
      }
      
      const task = allTasks[idx];
      ctx.addOutputLine(`Updating task: "${task.title}" to Completed...`, 'text-dim');
      
      try {
        const docRef = db.doc(db.db, 'tasks', task.taskId);
        await db.updateDoc(docRef, { completed: true });
        ctx.addOutputLine('Task marked as completed.', 'text-success');
      } catch (err) {
        ctx.queueOfflineChange('tasks', task.taskId, { completed: true });
        ctx.addOutputLine('Offline: Task update queued.', 'text-dim');
      }
    }
  },

  edit: {
    description: 'Mengubah judul task. Gunakan: edit <no_index> <judul_baru>',
    run: async (args, ctx) => {
      if (!ctx.currentUser) {
        ctx.addOutputLine('Error: Please login first.', 'text-error');
        return;
      }
      if (args.length < 2) {
        ctx.addOutputLine('Error: Usage: edit <no_index> <new_title>', 'text-error');
        return;
      }
      
      const allTasks = ctx.tasksList || [];
      const idx = parseInt(args[0], 10) - 1;
      const newTitle = args.slice(1).join(' ');
      
      if (isNaN(idx) || idx < 0 || idx >= allTasks.length) {
        ctx.addOutputLine('Error: Invalid task index.', 'text-error');
        return;
      }
      
      const task = allTasks[idx];
      ctx.addOutputLine(`Renaming task "${task.title}" to "${newTitle}"...`, 'text-dim');
      
      try {
        const docRef = db.doc(db.db, 'tasks', task.taskId);
        await db.updateDoc(docRef, { title: newTitle });
        ctx.addOutputLine('Task renamed successfully.', 'text-success');
      } catch (err) {
        ctx.queueOfflineChange('tasks', task.taskId, { title: newTitle });
        ctx.addOutputLine('Offline: Rename queued.', 'text-dim');
      }
    }
  },

  delete: {
    description: 'Menghapus task. Gunakan: delete <no_index>',
    run: async (args, ctx) => {
      if (!ctx.currentUser) {
        ctx.addOutputLine('Error: Please login first.', 'text-error');
        return;
      }
      if (args.length === 0) {
        ctx.addOutputLine('Error: Usage: delete <no_index>', 'text-error');
        return;
      }
      
      const allTasks = ctx.tasksList || [];
      const idx = parseInt(args[0], 10) - 1;
      
      if (isNaN(idx) || idx < 0 || idx >= allTasks.length) {
        ctx.addOutputLine('Error: Invalid task index.', 'text-error');
        return;
      }
      
      const task = allTasks[idx];
      ctx.addOutputLine(`Deleting task "${task.title}"...`, 'text-dim');
      
      try {
        const docRef = db.doc(db.db, 'tasks', task.taskId);
        await db.deleteDoc(docRef);
        ctx.addOutputLine('Task deleted.', 'text-success');
      } catch (err) {
        ctx.queueOfflineChange('tasks', task.taskId, { _deleted: true });
        ctx.addOutputLine('Offline: Delete queued.', 'text-dim');
      }
    }
  },

  clearcompleted: {
    description: 'Menghapus semua tugas yang telah diselesaikan',
    run: async (args, ctx) => {
      if (!ctx.currentUser) {
        ctx.addOutputLine('Error: Please login first.', 'text-error');
        return;
      }
      
      const completedTasks = (ctx.tasksList || []).filter(t => t.completed);
      if (completedTasks.length === 0) {
        ctx.addOutputLine('No completed tasks to clear.');
        return;
      }
      
      ctx.addOutputLine(`Clearing ${completedTasks.length} completed tasks...`, 'text-dim');
      
      for (const t of completedTasks) {
        try {
          const docRef = db.doc(db.db, 'tasks', t.taskId);
          await db.deleteDoc(docRef);
        } catch (e) {
          ctx.queueOfflineChange('tasks', t.taskId, { _deleted: true });
        }
      }
      ctx.addOutputLine('Completed tasks cleared.', 'text-success');
    }
  },

  // === NOTES MANAGEMENT ===
  note: {
    description: 'Mengelola catatan. Sub-perintah: list, add, delete, edit',
    run: async (args, ctx) => {
      if (!ctx.currentUser) {
        ctx.addOutputLine('Error: Please login first.', 'text-error');
        return;
      }

      if (args.length === 0) {
        ctx.addOutputLine('Usage: note [list|add|delete|edit]');
        return;
      }

      const sub = args[0].toLowerCase();
      const notesList = ctx.notesList || [];

      if (sub === 'list') {
        if (notesList.length === 0) {
          ctx.addOutputLine('No notes found. Use "note add" to write a note.');
          return;
        }
        ctx.addOutputLine('Saved Notes', 'text-success text-bold');
        ctx.addOutputLine('=========================================', 'text-dim');
        
        const headers = ['Index', 'Note Title', 'Content Sneak', 'Created At'];
        const rows = notesList.map((n, idx) => [
          idx + 1,
          n.title,
          n.content.substring(0, 30) + (n.content.length > 30 ? '...' : ''),
          n.createdAt.split('T')[0]
        ]);
        ctx.addOutputLine(renderAsciiTable(headers, rows));
      } 
      else if (sub === 'add') {
        if (args.length >= 3) {
          const title = args[1];
          const content = args.slice(2).join(' ');
          const noteData = {
            uid: ctx.currentUser.uid,
            title,
            content,
            createdAt: new Date().toISOString()
          };
          try {
            await db.addDoc(db.collection(db.db, 'notes'), noteData);
            ctx.addOutputLine(`Note "${title}" added successfully.`, 'text-success');
          } catch (e) {
            ctx.queueOfflineChange('notes', 'create', noteData);
            ctx.addOutputLine('Offline: Note queued.', 'text-dim');
          }
        } else {
          // Interactive note builder
          ctx.addOutputLine('Entering Interactive Note Editor...');
          ctx.setInteractiveState({
            command: 'note_add',
            step: 0,
            data: {}
          });
          ctx.addOutputLine('Enter note title:');
        }
      } 
      else if (sub === 'delete') {
        if (args.length < 2) {
          ctx.addOutputLine('Error: Usage: note delete <index>', 'text-error');
          return;
        }
        const idx = parseInt(args[1], 10) - 1;
        if (isNaN(idx) || idx < 0 || idx >= notesList.length) {
          ctx.addOutputLine('Error: Invalid index.', 'text-error');
          return;
        }
        const note = notesList[idx];
        try {
          await db.deleteDoc(db.doc(db.db, 'notes', note.noteId));
          ctx.addOutputLine('Note deleted.', 'text-success');
        } catch (e) {
          ctx.queueOfflineChange('notes', note.noteId, { _deleted: true });
          ctx.addOutputLine('Offline: Delete queued.', 'text-dim');
        }
      } 
      else if (sub === 'edit') {
        if (args.length < 2) {
          ctx.addOutputLine('Error: Usage: note edit <index>', 'text-error');
          return;
        }
        const idx = parseInt(args[1], 10) - 1;
        if (isNaN(idx) || idx < 0 || idx >= notesList.length) {
          ctx.addOutputLine('Error: Invalid index.', 'text-error');
          return;
        }
        const note = notesList[idx];
        ctx.addOutputLine(`Editing note: "${note.title}".`);
        ctx.setInteractiveState({
          command: 'note_edit',
          step: 0,
          data: { noteId: note.noteId, title: note.title }
        });
        ctx.addOutputLine(`Enter new content (Old: "${note.content}"):`);
      } 
      else {
        ctx.addOutputLine(`Unknown note subcommand: ${sub}. Use list, add, edit, delete.`, 'text-error');
      }
    }
  },

  // === PROJECT MANAGEMENT ===
  project: {
    description: 'Mengelola project/tautan. Sub-perintah: list, add, open, delete',
    run: async (args, ctx) => {
      if (!ctx.currentUser) {
        ctx.addOutputLine('Error: Please login first.', 'text-error');
        return;
      }
      
      if (args.length === 0) {
        ctx.addOutputLine('Usage: project [list|add|open|delete]');
        return;
      }
      
      const sub = args[0].toLowerCase();
      const projectsList = ctx.projectsList || [];
      
      if (sub === 'list') {
        if (projectsList.length === 0) {
          ctx.addOutputLine('No projects registered.');
          return;
        }
        ctx.addOutputLine('User Projects List', 'text-success text-bold');
        ctx.addOutputLine('=========================================', 'text-dim');
        const headers = ['Index', 'Project Name', 'Target URL', 'Description'];
        const rows = projectsList.map((p, idx) => [
          idx + 1,
          p.name,
          p.url,
          p.description || '-'
        ]);
        ctx.addOutputLine(renderAsciiTable(headers, rows));
      } 
      else if (sub === 'add') {
        if (args.length >= 3) {
          const name = args[1];
          const url = args[2];
          const description = args.slice(3).join(' ');
          const projectData = {
            uid: ctx.currentUser.uid,
            name,
            url,
            description,
            createdAt: new Date().toISOString()
          };
          try {
            await db.addDoc(db.collection(db.db, 'projects'), projectData);
            ctx.addOutputLine(`Project "${name}" added successfully.`, 'text-success');
          } catch (e) {
            ctx.queueOfflineChange('projects', 'create', projectData);
            ctx.addOutputLine('Offline: Project queued.', 'text-dim');
          }
        } else {
          // Interactive builder
          ctx.addOutputLine('Entering Interactive Project Manager...');
          ctx.setInteractiveState({
            command: 'project_add',
            step: 0,
            data: {}
          });
          ctx.addOutputLine('Enter project name:');
        }
      } 
      else if (sub === 'open') {
        if (args.length < 2) {
          ctx.addOutputLine('Error: Usage: project open <index>', 'text-error');
          return;
        }
        const idx = parseInt(args[1], 10) - 1;
        if (isNaN(idx) || idx < 0 || idx >= projectsList.length) {
          ctx.addOutputLine('Error: Invalid index.', 'text-error');
          return;
        }
        const project = projectsList[idx];
        ctx.addOutputLine(`Redirecting to: ${project.url}...`, 'text-success');
        window.open(project.url.startsWith('http') ? project.url : `https://${project.url}`, '_blank');
      } 
      else if (sub === 'delete') {
        if (args.length < 2) {
          ctx.addOutputLine('Error: Usage: project delete <index>', 'text-error');
          return;
        }
        const idx = parseInt(args[1], 10) - 1;
        if (isNaN(idx) || idx < 0 || idx >= projectsList.length) {
          ctx.addOutputLine('Error: Invalid index.', 'text-error');
          return;
        }
        const project = projectsList[idx];
        try {
          await db.deleteDoc(db.doc(db.db, 'projects', project.projectId));
          ctx.addOutputLine('Project deleted.', 'text-success');
        } catch (e) {
          ctx.queueOfflineChange('projects', project.projectId, { _deleted: true });
          ctx.addOutputLine('Offline: Delete queued.', 'text-dim');
        }
      } 
      else {
        ctx.addOutputLine(`Unknown subcommand: ${sub}`, 'text-error');
      }
    }
  },

  // === CALENDAR & EVENTS ===
  calendar: {
    description: 'Menampilkan kalender bulanan. Gunakan: calendar [bulan 1-12] [tahun]',
    run: (args, ctx) => {
      const date = new Date();
      let month = date.getMonth();
      let year = date.getFullYear();
      
      if (args.length >= 1) {
        const m = parseInt(args[0], 10);
        if (!isNaN(m) && m >= 1 && m <= 12) {
          month = m - 1;
        }
      }
      if (args.length >= 2) {
        const y = parseInt(args[1], 10);
        if (!isNaN(y)) {
          year = y;
        }
      }
      
      // Get event days for this specific month
      const events = ctx.eventsList || [];
      const eventDays = events
        .filter(e => {
          const eDate = new Date(e.date);
          return eDate.getMonth() === month && eDate.getFullYear() === year;
        })
        .map(e => new Date(e.date).getDate());
        
      ctx.addOutputLine(renderAsciiCalendar(year, month, eventDays));
      ctx.addOutputLine('\n* Menunjukkan tanggal dengan event terdaftar. Jalankan "agenda" untuk detail.');
    }
  },

  agenda: {
    description: 'Menampilkan semua acara kalender mendatang',
    run: (args, ctx) => {
      if (!ctx.currentUser) {
        ctx.addOutputLine('Error: Please login first.', 'text-error');
        return;
      }
      
      const events = ctx.eventsList || [];
      if (events.length === 0) {
        ctx.addOutputLine('No upcoming events registered. Use "event add" to register one.');
        return;
      }
      
      ctx.addOutputLine('Scheduled Events', 'text-success text-bold');
      ctx.addOutputLine('=========================================', 'text-dim');
      
      const sortedEvents = [...events].sort((a, b) => new Date(`${a.date}T${a.time || '00:00'}`) - new Date(`${b.date}T${b.time || '00:00'}`));
      
      const headers = ['Index', 'Event Title', 'Date', 'Time'];
      const rows = sortedEvents.map((e, idx) => [
        idx + 1,
        e.title,
        e.date,
        e.time || '-'
      ]);
      ctx.addOutputLine(renderAsciiTable(headers, rows));
    }
  },

  event: {
    description: 'Mengelola acara kalender. Sub-perintah: add, delete',
    run: async (args, ctx) => {
      if (!ctx.currentUser) {
        ctx.addOutputLine('Error: Please login first.', 'text-error');
        return;
      }
      
      if (args.length === 0) {
        ctx.addOutputLine('Usage: event [add|delete]');
        return;
      }
      
      const sub = args[0].toLowerCase();
      const events = ctx.eventsList || [];
      
      if (sub === 'add') {
        if (args.length >= 4) {
          const title = args[1];
          const date = args[2]; // YYYY-MM-DD
          const time = args[3]; // HH:MM
          
          const eventData = {
            uid: ctx.currentUser.uid,
            title,
            date,
            time,
            createdAt: new Date().toISOString()
          };
          
          try {
            await db.addDoc(db.collection(db.db, 'events'), eventData);
            ctx.addOutputLine(`Event "${title}" scheduled on ${date} at ${time}.`, 'text-success');
          } catch (e) {
            ctx.queueOfflineChange('events', 'create', eventData);
            ctx.addOutputLine('Offline: Event queued.', 'text-dim');
          }
        } else {
          // Interactive builder
          ctx.addOutputLine('Entering Interactive Event Scheduler...');
          ctx.setInteractiveState({
            command: 'event_add',
            step: 0,
            data: {}
          });
          ctx.addOutputLine('Enter event title:');
        }
      } 
      else if (sub === 'delete') {
        if (args.length < 2) {
          ctx.addOutputLine('Error: Usage: event delete <index>', 'text-error');
          return;
        }
        const idx = parseInt(args[1], 10) - 1;
        if (isNaN(idx) || idx < 0 || idx >= events.length) {
          ctx.addOutputLine('Error: Invalid index.', 'text-error');
          return;
        }
        const eventItem = events[idx];
        try {
          await db.deleteDoc(db.doc(db.db, 'events', eventItem.eventId));
          ctx.addOutputLine('Event cancelled/deleted.', 'text-success');
        } catch (e) {
          ctx.queueOfflineChange('events', eventItem.eventId, { _deleted: true });
          ctx.addOutputLine('Offline: Event cancel queued.', 'text-dim');
        }
      } 
      else {
        ctx.addOutputLine(`Unknown subcommand: ${sub}`, 'text-error');
      }
    }
  },

  // === WEATHER & FORECAST ===
  weather: {
    description: 'Menampilkan cuaca langsung di kota tertentu. Gunakan: weather <kota>',
    run: async (args, ctx) => {
      if (args.length === 0) {
        ctx.addOutputLine('Error: Missing city parameter. Example: weather surabaya', 'text-error');
        return;
      }
      
      const city = args.join(' ');
      ctx.addOutputLine(`Fetching live weather data for "${city}"...`, 'text-dim');
      
      const w = await fetchWeather(city);
      if (w.error) {
        ctx.addOutputLine(`Error: ${w.error}`, 'text-error');
        return;
      }
      
      ctx.addOutputLine(`Weather Report: ${w.cityName}, ${w.country}`, 'text-success text-bold');
      ctx.addOutputLine('=========================================', 'text-dim');
      ctx.addOutputLine(`Temperature : ${w.temp}°C`);
      ctx.addOutputLine(`Feels Like  : ${w.feelsLike}°C`);
      ctx.addOutputLine(`Conditions  : ${w.description}`);
      ctx.addOutputLine(`Humidity    : ${w.humidity}%`);
      ctx.addOutputLine(`Wind Speed  : ${w.wind} km/h`);
    }
  },

  forecast: {
    description: 'Menampilkan perkiraan cuaca 3 hari ke depan untuk kota tertentu',
    run: async (args, ctx) => {
      if (args.length === 0) {
        ctx.addOutputLine('Error: Missing city parameter. Example: forecast jakarta', 'text-error');
        return;
      }
      
      const city = args.join(' ');
      ctx.addOutputLine(`Fetching forecast data for "${city}"...`, 'text-dim');
      
      try {
        // Geocode
        const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;
        const geoRes = await fetch(geoUrl);
        const geoData = await geoRes.json();
        
        if (!geoData.results || geoData.results.length === 0) {
          throw new Error(`City "${city}" not found.`);
        }
        
        const { latitude, longitude, name, country } = geoData.results[0];
        
        // 3-day forecast
        const fUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto`;
        const fRes = await fetch(fUrl);
        const fData = await fRes.json();
        
        if (!fData.daily) {
          throw new Error('Forecast data not available.');
        }
        
        const d = fData.daily;
        ctx.addOutputLine(`Weather Forecast: ${name}, ${country}`, 'text-success text-bold');
        ctx.addOutputLine('=========================================', 'text-dim');
        
        const headers = ['Date', 'Min Temp', 'Max Temp', 'Condition Code'];
        const rows = [];
        
        // Let's do 3 days
        for (let i = 0; i < 3; i++) {
          rows.push([
            d.time[i],
            `${Math.round(d.temperature_2m_min[i])}°C`,
            `${Math.round(d.temperature_2m_max[i])}°C`,
            d.weather_code[i]
          ]);
        }
        
        ctx.addOutputLine(renderAsciiTable(headers, rows));
        ctx.addOutputLine('Codes: 0=Clear, 3=Overcast, 61=Rain, 95=Thunderstorm');
      } catch (err) {
        ctx.addOutputLine(`Error: ${err.message}`, 'text-error');
      }
    }
  },

  // === SHORTCUTS ===
  goto: {
    description: 'Membuka tautan produktivitas eksternal [github|gmail|youtube|linkedin]',
    run: (args, ctx) => {
      if (args.length === 0) {
        ctx.addOutputLine('Usage: goto [github|gmail|youtube|linkedin]');
        return;
      }
      
      const target = args[0].toLowerCase();
      const urls = {
        github: 'https://github.com',
        gmail: 'https://mail.google.com',
        youtube: 'https://youtube.com',
        linkedin: 'https://linkedin.com'
      };
      
      if (urls[target]) {
        ctx.addOutputLine(`Opening ${target} in a new tab...`, 'text-success');
        window.open(urls[target], '_blank');
      } else {
        ctx.addOutputLine(`Shortcut "${target}" not found. Available: github, gmail, youtube, linkedin`, 'text-error');
      }
    }
  },

  // === UTILITIES ===
  echo: {
    description: 'Mencetak teks yang dimasukkan ke layar terminal',
    run: (args, ctx) => {
      ctx.addOutputLine(args.join(' '));
    }
  },

  calc: {
    description: 'Kalkulator matematika sederhana. Gunakan: calc <ekspresi_matematika>',
    run: (args, ctx) => {
      if (args.length === 0) {
        ctx.addOutputLine('Error: Missing mathematical expression.', 'text-error');
        return;
      }
      const expr = args.join('');
      // Safe execution using math parser constraint
      const sanitized = expr.replace(/[^0-9+\-*/().\s]/g, '');
      try {
        // eslint-disable-next-line no-eval
        const result = Function(`"use strict"; return (${sanitized})`)();
        ctx.addOutputLine(`Result: ${result}`, 'text-success text-bold');
      } catch (e) {
        ctx.addOutputLine('Error: Invalid expression.', 'text-error');
      }
    }
  },

  uuid: {
    description: 'Menghasilkan UUID (Universally Unique Identifier) secara acak',
    run: (args, ctx) => {
      const uuid = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
      });
      ctx.addOutputLine(uuid, 'text-accent');
    }
  },

  random: {
    description: 'Menghasilkan angka acak antara min dan max. Gunakan: random <min> <max>',
    run: (args, ctx) => {
      const min = parseInt(args[0], 10) || 1;
      const max = parseInt(args[1], 10) || 100;
      
      if (min >= max) {
        ctx.addOutputLine('Error: Min must be less than Max.', 'text-error');
        return;
      }
      
      const rand = Math.floor(Math.random() * (max - min + 1)) + min;
      ctx.addOutputLine(`Random number [${min}-${max}]: ${rand}`);
    }
  },

  password: {
    description: 'Menghasilkan kata sandi aman. Gunakan: password <panjang>',
    run: (args, ctx) => {
      const len = parseInt(args[0], 10) || 16;
      if (len < 6 || len > 128) {
        ctx.addOutputLine('Error: Password length must be between 6 and 128.', 'text-error');
        return;
      }
      
      const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+~`|}{[]:;?><,./-=';
      let pass = '';
      for (let i = 0; i < len; i++) {
        pass += chars[Math.floor(Math.random() * chars.length)];
      }
      ctx.addOutputLine(`Generated secure password:`, 'text-dim');
      ctx.addOutputLine(pass, 'text-accent text-bold');
    }
  },

  base64: {
    description: 'Melakukan encoding atau decoding Base64. Gunakan: base64 [encode|decode] <teks>',
    run: (args, ctx) => {
      if (args.length < 2) {
        ctx.addOutputLine('Error: Usage: base64 [encode|decode] <text>', 'text-error');
        return;
      }
      const action = args[0].toLowerCase();
      const text = args.slice(1).join(' ');
      
      try {
        if (action === 'encode') {
          ctx.addOutputLine(btoa(unescape(encodeURIComponent(text))), 'text-accent');
        } else if (action === 'decode') {
          ctx.addOutputLine(decodeURIComponent(escape(atob(text))));
        } else {
          ctx.addOutputLine('Error: Action must be "encode" or "decode".', 'text-error');
        }
      } catch (e) {
        ctx.addOutputLine('Error: Base64 operation failed (Invalid input).', 'text-error');
      }
    }
  },

  qr: {
    description: 'Membuat visualisasi kode QR berbasis ASCII. Gunakan: qr <teks>',
    run: (args, ctx) => {
      if (args.length === 0) {
        ctx.addOutputLine('Error: Usage: qr <text_to_encode>', 'text-error');
        return;
      }
      const text = args.join(' ');
      ctx.addOutputLine(`Generating QR Code for: "${text}"`, 'text-dim');
      ctx.addOutputLine(generateAsciiQrCode(text));
    }
  },

  timer: {
    description: 'Menyalakan timer mundur. Gunakan: timer <detik>',
    run: (args, ctx) => {
      const seconds = parseInt(args[0], 10);
      if (isNaN(seconds) || seconds <= 0) {
        ctx.addOutputLine('Error: Please specify positive seconds. Example: timer 10', 'text-error');
        return;
      }
      
      ctx.addOutputLine(`Starting timer for ${seconds} seconds... Press Ctrl+C to cancel.`, 'text-success');
      ctx.startTimer(seconds);
    }
  },

  countdown: {
    description: 'Menghitung waktu mundur ke tanggal tertentu. Gunakan: countdown <YYYY-MM-DD>',
    run: (args, ctx) => {
      if (args.length === 0) {
        ctx.addOutputLine('Error: Please specify target date. Example: countdown 2026-12-31', 'text-error');
        return;
      }
      
      const targetStr = args[0];
      const target = new Date(targetStr);
      
      if (isNaN(target.getTime())) {
        ctx.addOutputLine('Error: Invalid date format. Use YYYY-MM-DD.', 'text-error');
        return;
      }
      
      const now = new Date();
      const diff = target.getTime() - now.getTime();
      
      if (diff <= 0) {
        ctx.addOutputLine(`The date ${targetStr} has already passed!`);
        return;
      }
      
      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      
      ctx.addOutputLine(`Time remaining until ${targetStr}:`, 'text-bold');
      ctx.addOutputLine(`  ${days} Days, ${hours} Hours, ${mins} Minutes`, 'text-accent');
    }
  },

  clock: {
    description: 'Menampilkan jam besar dalam format ASCII (Real-time)',
    run: (args, ctx) => {
      ctx.startAsciiClock();
    }
  },

  // === VIRTUAL FILE SYSTEM ===
  pwd: {
    description: 'Menampilkan direktori kerja saat ini',
    run: (args, ctx) => {
      ctx.addOutputLine(ctx.currentDirectory);
    }
  },

  ls: {
    description: 'Menampilkan isi dari direktori saat ini',
    run: (args, ctx) => {
      const vfs = ctx.vfs;
      const curDir = ctx.currentDirectory;
      const node = vfs[curDir];
      
      if (!node || node.type !== 'dir') {
        ctx.addOutputLine('Error: Invalid directory context.', 'text-error');
        return;
      }
      
      if (!node.children || node.children.length === 0) {
        ctx.addOutputLine('(empty directory)', 'text-dim');
        return;
      }
      
      // Let's print files and folders
      node.children.forEach(childName => {
        const childPath = curDir === '/' ? `/${childName}` : `${curDir}/${childName}`;
        const childNode = vfs[childPath];
        if (childNode && childNode.type === 'dir') {
          ctx.addOutputLine(`${childName}/`, 'text-success text-bold');
        } else {
          ctx.addOutputLine(childName);
        }
      });
    }
  },

  cd: {
    description: 'Mengubah direktori kerja. Gunakan: cd <direktori>',
    run: (args, ctx) => {
      if (args.length === 0 || args[0] === '~') {
        ctx.setCurrentDirectory('/home');
        return;
      }
      
      let target = args[0];
      const vfs = ctx.vfs;
      const curDir = ctx.currentDirectory;
      
      let fullPath = '';
      if (target.startsWith('/')) {
        fullPath = target;
      } else {
        fullPath = curDir === '/' ? `/${target}` : `${curDir}/${target}`;
      }
      
      // Clean up path (e.g. resolve '.' and '..')
      const parts = fullPath.split('/').filter(p => p !== '' && p !== '.');
      const stack = [];
      for (const part of parts) {
        if (part === '..') {
          stack.pop();
        } else {
          stack.push(part);
        }
      }
      
      const resolvedPath = '/' + stack.join('/');
      
      if (vfs[resolvedPath] && vfs[resolvedPath].type === 'dir') {
        ctx.setCurrentDirectory(resolvedPath);
      } else {
        ctx.addOutputLine(`cd: no such file or directory: ${target}`, 'text-error');
      }
    }
  },

  mkdir: {
    description: 'Membuat folder virtual baru',
    run: (args, ctx) => {
      if (args.length === 0) {
        ctx.addOutputLine('mkdir: missing operand', 'text-error');
        return;
      }
      
      const folderName = args[0];
      if (/[^a-zA-Z0-9_\-]/.test(folderName)) {
        ctx.addOutputLine('mkdir: invalid directory name', 'text-error');
        return;
      }
      
      const curDir = ctx.currentDirectory;
      const newPath = curDir === '/' ? `/${folderName}` : `${curDir}/${folderName}`;
      
      if (ctx.vfs[newPath]) {
        ctx.addOutputLine(`mkdir: cannot create directory '${folderName}': File exists`, 'text-error');
        return;
      }
      
      ctx.createVirtualDir(curDir, folderName);
      ctx.addOutputLine(`Directory "${folderName}" created virtually.`, 'text-success');
    }
  },

  touch: {
    description: 'Membuat file virtual baru kosong',
    run: (args, ctx) => {
      if (args.length === 0) {
        ctx.addOutputLine('touch: missing file operand', 'text-error');
        return;
      }
      
      const fileName = args[0];
      const curDir = ctx.currentDirectory;
      const newPath = curDir === '/' ? `/${fileName}` : `${curDir}/${fileName}`;
      
      if (ctx.vfs[newPath]) {
        // Just update timestamp virtually (do nothing in mock)
        return;
      }
      
      ctx.createVirtualFile(curDir, fileName, '');
      ctx.addOutputLine(`File "${fileName}" touched.`, 'text-success');
    }
  },

  cat: {
    description: 'Menampilkan isi file virtual. Gunakan: cat <nama_file>',
    run: (args, ctx) => {
      if (args.length === 0) {
        ctx.addOutputLine('cat: missing file name', 'text-error');
        return;
      }
      
      const fileName = args[0];
      const curDir = ctx.currentDirectory;
      const filePath = curDir === '/' ? `/${fileName}` : `${curDir}/${fileName}`;
      const vfs = ctx.vfs;
      
      if (vfs[filePath] && vfs[filePath].type === 'file') {
        ctx.addOutputLine(vfs[filePath].content);
      } else if (vfs[filePath] && vfs[filePath].type === 'dir') {
        ctx.addOutputLine(`cat: ${fileName}: Is a directory`, 'text-error');
      } else {
        ctx.addOutputLine(`cat: ${fileName}: No such file or directory`, 'text-error');
      }
    }
  },

  tree: {
    description: 'Menampilkan diagram struktur direktori virtual',
    run: (args, ctx) => {
      ctx.addOutputLine(renderAsciiTree(ctx.vfs, '/'));
    }
  },

  // === AI COMMAND (Gemini) ===
  ai: {
    description: 'Mengintegrasikan AI Gemini. Sub-perintah: key <your_key>, ask <prompt>, summarize, translate, roadmap',
    run: async (args, ctx) => {
      if (args.length === 0) {
        ctx.addOutputLine('Gemini AI Command Interface', 'text-success text-bold');
        ctx.addOutputLine('===========================', 'text-dim');
        ctx.addOutputLine('Gunakan perintah berikut:');
        ctx.addOutputLine('  ai key <api_key>      - Memasang API Key Gemini Anda (disimpan lokal)');
        ctx.addOutputLine('  ai ask <pertanyaan>   - Bertanya secara bebas ke Gemini AI');
        ctx.addOutputLine('  ai summarize          - Merangkum semua task aktif Anda hari ini');
        ctx.addOutputLine('  ai translate <text>   - Menterjemahkan teks ke Bahasa Inggris/Indonesia');
        ctx.addOutputLine('  ai roadmap <topic>    - Membuat roadmap belajar/kerja terstruktur');
        return;
      }
      
      const sub = args[0].toLowerCase();
      
      // Save Key
      if (sub === 'key') {
        if (args.length < 2) {
          ctx.addOutputLine('Error: Missing API Key. Usage: ai key YOUR_GEMINI_API_KEY', 'text-error');
          return;
        }
        const key = args[1];
        localStorage.setItem('iki_gemini_api_key', key);
        ctx.addOutputLine('Gemini API Key configured and saved locally in your browser.', 'text-success');
        return;
      }
      
      const apiKey = localStorage.getItem('iki_gemini_api_key');
      
      // AI Ask
      if (sub === 'ask') {
        if (args.length < 2) {
          ctx.addOutputLine('Error: Please type a question. Example: ai ask what is React?', 'text-error');
          return;
        }
        const prompt = args.slice(1).join(' ');
        ctx.addOutputLine('Contacting Gemini AI server...', 'text-dim');
        
        const res = await callGemini(prompt, apiKey);
        if (res.error) {
          ctx.addOutputLine(`AI Error: ${res.error}`, 'text-error');
        } else {
          ctx.addOutputLine('\nGemini Copilot Response:', 'text-success text-bold');
          ctx.addOutputLine(res.text);
        }
      }
      
      // AI Summarize (Summarizes current tasks and notes)
      else if (sub === 'summarize') {
        const tasks = ctx.tasksList || [];
        const notes = ctx.notesList || [];
        
        if (tasks.length === 0 && notes.length === 0) {
          ctx.addOutputLine('No tasks or notes found to summarize.');
          return;
        }
        
        const tasksSummary = tasks.map(t => `- [${t.completed ? 'Done' : 'Pending'}] ${t.title} (${t.priority} priority)`).join('\n');
        const notesSummary = notes.map(n => `- Note: ${n.title}`).join('\n');
        
        const prompt = `Here is my current productivity items:\n\nTasks:\n${tasksSummary}\n\nNotes:\n${notesSummary}\n\nPlease summarize my productivity status for today, highlight priorities, and give me a motivating 3-sentence action plan. Keep it concise.`;
        
        ctx.addOutputLine('Summarizing your items with Gemini...', 'text-dim');
        
        const res = await callGemini(prompt, apiKey);
        if (res.error) {
          // Simulated summary as fallback
          ctx.addOutputLine('\n[Offline Fallback] Productivity Summary:', 'text-success text-bold');
          ctx.addOutputLine(`You have ${tasks.filter(t => !t.completed).length} active tasks and ${notes.length} notes.`);
          ctx.addOutputLine('Focus on finishing high-priority items first. Check "stats" to analyze your progress.');
        } else {
          ctx.addOutputLine('\nGemini AI Productivity Summary:', 'text-success text-bold');
          ctx.addOutputLine(res.text);
        }
      }
      
      // AI Translate
      else if (sub === 'translate') {
        if (args.length < 2) {
          ctx.addOutputLine('Error: Usage: ai translate <text_to_translate>', 'text-error');
          return;
        }
        const text = args.slice(1).join(' ');
        const prompt = `Translate this text. If it is in English, translate to Indonesian. If it is in Indonesian (or any other language), translate to English. Output only the translated text:\n\n"${text}"`;
        
        ctx.addOutputLine('Translating text...', 'text-dim');
        const res = await callGemini(prompt, apiKey);
        if (res.error) {
          ctx.addOutputLine(`AI Error: ${res.error}`, 'text-error');
        } else {
          ctx.addOutputLine('\nTranslated Output:', 'text-success');
          ctx.addOutputLine(res.text.trim());
        }
      }
      
      // AI Roadmap
      else if (sub === 'roadmap') {
        if (args.length < 2) {
          ctx.addOutputLine('Error: Usage: ai roadmap <learning_topic_or_goal>', 'text-error');
          return;
        }
        const topic = args.slice(1).join(' ');
        const prompt = `Generate a structured, step-by-step learning roadmap for: "${topic}". Use clean ASCII bullet points or list format. Limit to 5 major phases. Keep explanations brief.`;
        
        ctx.addOutputLine(`Generating learning roadmap for "${topic}"...`, 'text-dim');
        const res = await callGemini(prompt, apiKey);
        if (res.error) {
          ctx.addOutputLine(`AI Error: ${res.error}`, 'text-error');
        } else {
          ctx.addOutputLine(`\nRoadmap: ${topic}`, 'text-success text-bold');
          ctx.addOutputLine(res.text);
        }
      }
      
      else {
        ctx.addOutputLine(`Unknown AI subcommand: ${sub}. Available: key, ask, summarize, translate, roadmap.`, 'text-error');
      }
    }
  }
};
