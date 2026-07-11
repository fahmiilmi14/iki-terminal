import { useState, useEffect, useRef } from 'react';
import * as db from './firebase';
import { commands, parseArgs } from './commands';
import { getAsciiClock } from './utils';

const DEFAULT_VFS = {
  '/': { type: 'dir', children: ['home', 'settings', 'about'] },
  '/home': { type: 'dir', children: ['tasks', 'notes', 'projects', 'downloads'] },
  '/home/tasks': { type: 'dir', children: [] },
  '/home/notes': { type: 'dir', children: [] },
  '/home/projects': { type: 'dir', children: [] },
  '/home/downloads': { type: 'dir', children: [] },
  '/settings': { type: 'dir', children: ['config.txt'] },
  '/settings/config.txt': { type: 'file', content: 'theme: matrix\nfont: JetBrains Mono\nclockFormat: 24h\nasciiStyle: blocks' },
  '/about': { type: 'dir', children: ['readme.txt'] },
  '/about/readme.txt': { type: 'file', content: 'IKI Terminal v1.0\nCreated by Fahmi.\nCloud-synchronized Productivity Operating System.' }
};

function App() {
  // UI and Shell states
  const [theme, setTheme] = useState('matrix');
  const [isInitializing, setIsInitializing] = useState(true);
  const [initLogs, setInitLogs] = useState([]);
  const [currentDirectory, setCurrentDirectory] = useState('/home');
  const [commandHistory, setCommandHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [inputValue, setInputValue] = useState('');
  const [outputLines, setOutputLines] = useState([]);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  
  // Database content states
  const [currentUser, setCurrentUser] = useState(null);
  const [tasksList, setTasksList] = useState([]);
  const [notesList, setNotesList] = useState([]);
  const [projectsList, setProjectsList] = useState([]);
  const [eventsList, setEventsList] = useState([]);
  const [notifications, setNotifications] = useState([
    { time: new Date().toLocaleTimeString(), message: 'Cloud productivity kernel initialized.' }
  ]);
  
  // Virtual File System State
  const [vfs, setVfs] = useState(DEFAULT_VFS);

  // Command Palette & Mode states
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [paletteSearch, setPaletteSearch] = useState('');
  const [paletteIndex, setPaletteIndex] = useState(0);
  const [interactiveState, setInteractiveState] = useState(null); // { command, step, data }
  
  // Timer & Clock modes
  const [timerActive, setTimerActive] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [clockActive, setClockActive] = useState(false);
  const [clockTime, setClockTime] = useState(new Date());

  // Offline Sync Queue
  const [syncQueue, setSyncQueue] = useState([]);

  // Refs for auto-scroll and input focus
  const terminalEndRef = useRef(null);
  const inputRef = useRef(null);
  const containerRef = useRef(null);
  const hasInitialized = useRef(false);

  // Status Bar live clock
  const [statusBarTime, setStatusBarTime] = useState(new Date());

  // 1. Startup Process Simulator (Max 2 seconds)
  useEffect(() => {
    if (hasInitialized.current) return;
    hasInitialized.current = true;

    const startupSequence = [
      { text: 'Initializing Cloud...', delay: 100 },
      { text: 'Loading Firebase modules...', delay: 400 },
      { text: `Authentication mode: ${db.isFirebaseConfigured ? 'REMOTE_CLOUDSYNC' : 'LOCAL_SANDBOX'}`, delay: 800 },
      { text: 'Synchronizing device keys...', delay: 1100 },
      { text: 'System ready.', delay: 1400 }
    ];

    startupSequence.forEach((step) => {
      setTimeout(() => {
        setInitLogs(prev => [...prev, step.text]);
      }, step.delay);
    });

    setTimeout(() => {
      setIsInitializing(false);
      // Run neofetch or standard dashboard to start
      addOutputLine('────────────────────────────────────────────────────────────', 'text-dim');
      addOutputLine('         ██╗██╗  ██╗██╗', 'text-success');
      addOutputLine('         ██║██║ ██╔╝██║', 'text-success');
      addOutputLine('         ██║█████╔╝ ██║', 'text-success');
      addOutputLine('         ██║██╔═██╗ ██║', 'text-success');
      addOutputLine('         ██║██║  ██╗██║', 'text-success');
      addOutputLine('         ╚═╝╚═╝  ╚═╝╚═╝', 'text-success');
      addOutputLine('');
      addOutputLine(`        ${new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`);
      addOutputLine(`          ${new Date().toLocaleTimeString('en-US', { timeZoneName: 'short' })}`);
      addOutputLine('');
      addOutputLine(`Cloud Connected ✓ ${db.isFirebaseConfigured ? '(Remote)' : '(Local sandbox)'}`, 'text-success');
      addOutputLine('Type "help" to begin or press Ctrl+K for command palette.');
      addOutputLine('────────────────────────────────────────────────────────────', 'text-dim');
    }, 1800);
  }, []);

  // 2. Realtime Status Bar clock
  useEffect(() => {
    const timer = setInterval(() => {
      setStatusBarTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // 3. Online/Offline Network Status Tracker
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      addNotification('Network connection restored. Syncing changes...');
      triggerSyncQueue();
    };
    const handleOffline = () => {
      setIsOnline(false);
      addNotification('Connection lost. Switching to offline queue.');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [syncQueue]);

  // 4. Firebase Authentication listener
  useEffect(() => {
    const unsubscribe = db.onAuthStateChanged(db.auth, (user) => {
      if (user) {
        setCurrentUser(user);
        addNotification(`User ${user.email} authenticated.`);
        // Load user settings if any
        if (db.isFirebaseConfigured) {
          const settingsRef = db.doc(db.db, 'settings', user.uid);
          db.onSnapshot(settingsRef, (snap) => {
            if (snap.exists()) {
              const data = snap.data();
              if (data.theme) setTheme(data.theme);
            }
          });
        }
      } else {
        setCurrentUser(null);
        setTasksList([]);
        setNotesList([]);
        setProjectsList([]);
        setEventsList([]);
        addNotification('User logged out. Guest session.');
      }
    });
    return unsubscribe;
  }, []);

  // 5. Database Subscriptions (Realtime Listeners)
  useEffect(() => {
    if (!currentUser) {
      // Local Guest storage load
      const loadLocalData = () => {
        setTasksList(JSON.parse(localStorage.getItem('iki_db_tasks') || '[]'));
        setNotesList(JSON.parse(localStorage.getItem('iki_db_notes') || '[]'));
        setProjectsList(JSON.parse(localStorage.getItem('iki_db_projects') || '[]'));
        setEventsList(JSON.parse(localStorage.getItem('iki_db_events') || '[]'));
      };
      
      loadLocalData();
      
      // Listen to storage events for local multitasking sync
      window.addEventListener('storage', loadLocalData);
      return () => window.removeEventListener('storage', loadLocalData);
    }

    // Authenticated Firestore subscribers
    const u = currentUser.uid;
    const unsubTasks = db.onSnapshot(
      db.query(db.collection(db.db, 'tasks'), db.where('uid', '==', u), db.orderBy('createdAt', 'asc')),
      (snap) => setTasksList(snap.docs.map(doc => ({ taskId: doc.id, ...doc.data() })))
    );
    const unsubNotes = db.onSnapshot(
      db.query(db.collection(db.db, 'notes'), db.where('uid', '==', u), db.orderBy('createdAt', 'asc')),
      (snap) => setNotesList(snap.docs.map(doc => ({ noteId: doc.id, ...doc.data() })))
    );
    const unsubProjects = db.onSnapshot(
      db.query(db.collection(db.db, 'projects'), db.where('uid', '==', u), db.orderBy('createdAt', 'asc')),
      (snap) => setProjectsList(snap.docs.map(doc => ({ projectId: doc.id, ...doc.data() })))
    );
    const unsubEvents = db.onSnapshot(
      db.query(db.collection(db.db, 'events'), db.where('uid', '==', u)),
      (snap) => setEventsList(snap.docs.map(doc => ({ eventId: doc.id, ...doc.data() })))
    );

    return () => {
      unsubTasks();
      unsubNotes();
      unsubProjects();
      unsubEvents();
    };
  }, [currentUser]);

  // 6. Sync VFS to database changes
  useEffect(() => {
    setVfs(prev => {
      const next = { ...prev };
      
      // Clean out old database files
      Object.keys(next).forEach(path => {
        if (
          path.startsWith('/home/tasks/') || 
          path.startsWith('/home/notes/') || 
          path.startsWith('/home/projects/')
        ) {
          delete next[path];
        }
      });
      
      // Sync tasks
      const taskFiles = [];
      tasksList.forEach((t, idx) => {
        const fileName = `${idx + 1}-${t.title.toLowerCase().replace(/[^a-z0-9]/g, '-')}.txt`;
        taskFiles.push(fileName);
        next[`/home/tasks/${fileName}`] = {
          type: 'file',
          content: `Title: ${t.title}\nCompleted: ${t.completed ? 'Yes' : 'No'}\nPriority: ${t.priority.toUpperCase()}\nDeadline: ${t.deadline || 'None'}\nCreated At: ${t.createdAt}`
        };
      });
      next['/home/tasks'] = { 
        ...next['/home/tasks'],
        type: 'dir', 
        children: [
          ...(next['/home/tasks']?.children || []).filter(c => !c.match(/^\d+-/)),
          ...taskFiles
        ] 
      };

      // Sync notes
      const noteFiles = [];
      notesList.forEach((n, idx) => {
        const fileName = `${idx + 1}-${n.title.toLowerCase().replace(/[^a-z0-9]/g, '-')}.txt`;
        noteFiles.push(fileName);
        next[`/home/notes/${fileName}`] = {
          type: 'file',
          content: `Title: ${n.title}\nCreated At: ${n.createdAt}\n\n${n.content}`
        };
      });
      next['/home/notes'] = { 
        ...next['/home/notes'],
        type: 'dir', 
        children: [
          ...(next['/home/notes']?.children || []).filter(c => !c.match(/^\d+-/)),
          ...noteFiles
        ] 
      };

      // Sync projects
      const projectFiles = [];
      projectsList.forEach((p, idx) => {
        const fileName = `${idx + 1}-${p.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}.txt`;
        projectFiles.push(fileName);
        next[`/home/projects/${fileName}`] = {
          type: 'file',
          content: `Project Name: ${p.name}\nURL: ${p.url}\nDescription: ${p.description || 'None'}\nCreated At: ${p.createdAt}`
        };
      });
      next['/home/projects'] = { 
        ...next['/home/projects'],
        type: 'dir', 
        children: [
          ...(next['/home/projects']?.children || []).filter(c => !c.match(/^\d+-/)),
          ...projectFiles
        ] 
      };

      return next;
    });
  }, [tasksList, notesList, projectsList]);

  // 7. Auto-scroll terminal when new output lines are printed
  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [outputLines, isInitializing]);

  // 8. Ticking active timer / countdown clock
  useEffect(() => {
    let interval;
    if (timerActive && timerSeconds > 0) {
      interval = setInterval(() => {
        setTimerSeconds(s => {
          if (s <= 1) {
            setTimerActive(false);
            addNotification('Timer expired!');
            addOutputLine('\n🔔 BEEP BEEP! Timer has ended! 🔔', 'text-success text-bold');
            return 0;
          }
          return s - 1;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [timerActive, timerSeconds]);

  useEffect(() => {
    let interval;
    if (clockActive) {
      interval = setInterval(() => {
        setClockTime(new Date());
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [clockActive]);

  // Core shell helper functions
  const addOutputLine = (text, className = '') => {
    setOutputLines(prev => [...prev, { id: Math.random().toString(), text, className }]);
  };

  const clearOutput = () => {
    setOutputLines([]);
  };

  const addNotification = (message) => {
    const time = new Date().toLocaleTimeString();
    setNotifications(prev => [...prev, { time, message }]);
  };

  // VFS directory helpers for mkdir and touch
  const createVirtualDir = (parentDir, folderName) => {
    setVfs(prev => {
      const next = { ...prev };
      const newPath = parentDir === '/' ? `/${folderName}` : `${parentDir}/${folderName}`;
      next[newPath] = { type: 'dir', children: [] };
      
      const parent = next[parentDir];
      if (parent && parent.children) {
        if (!parent.children.includes(folderName)) {
          parent.children = [...parent.children, folderName];
        }
      }
      return next;
    });
  };

  const createVirtualFile = (parentDir, fileName, content) => {
    setVfs(prev => {
      const next = { ...prev };
      const newPath = parentDir === '/' ? `/${fileName}` : `${parentDir}/${fileName}`;
      next[newPath] = { type: 'file', content };
      
      const parent = next[parentDir];
      if (parent && parent.children) {
        if (!parent.children.includes(fileName)) {
          parent.children = [...parent.children, fileName];
        }
      }
      return next;
    });
  };

  // Queue changes made offline
  const queueOfflineChange = (collectionName, actionOrId, data) => {
    const newItem = { collectionName, actionOrId, data, timestamp: Date.now() };
    const queue = [...syncQueue, newItem];
    setSyncQueue(queue);
    localStorage.setItem('iki_sync_queue', JSON.stringify(queue));
    addNotification(`Offline queued: ${collectionName} update.`);
  };

  const triggerSyncQueue = async () => {
    if (syncQueue.length === 0) return;
    addOutputLine('Syncing local queue with Firestore...', 'text-dim');
    
    for (const item of syncQueue) {
      try {
        if (item.actionOrId === 'create') {
          await db.addDoc(db.collection(db.db, item.collectionName), item.data);
        } else if (item.data._deleted) {
          await db.deleteDoc(db.doc(db.db, item.collectionName, item.actionOrId));
        } else {
          await db.updateDoc(db.doc(db.db, item.collectionName, item.actionOrId), item.data);
        }
      } catch (err) {
        console.error('Failed to sync queue item:', err);
      }
    }
    
    setSyncQueue([]);
    localStorage.removeItem('iki_sync_queue');
    addOutputLine('Syncing complete. Collections aligned.', 'text-success');
    addNotification('Local database synced with Cloud storage.');
  };

  // Timer command handlers
  const startTimer = (secs) => {
    setTimerSeconds(secs);
    setTimerActive(true);
  };

  const startAsciiClock = () => {
    setClockActive(true);
  };

  // Get statistics for dashboard and neofetch
  const getDbStats = () => {
    return {
      tasks: tasksList.length,
      completedTasks: tasksList.filter(t => t.completed).length,
      notes: notesList.length,
      projects: projectsList.length
    };
  };

  // Get upcoming events
  const getUpcomingEvents = () => {
    const todayStr = new Date().toISOString().split('T')[0];
    return eventsList.filter(e => e.date >= todayStr).slice(0, 3);
  };

  // Autocomplete command/subcommand/VFS file
  const handleAutocomplete = () => {
    if (!inputValue) return;
    const parts = inputValue.split(' ');
    
    if (parts.length === 1) {
      // Autocomplete command names
      const cmdQuery = parts[0].toLowerCase();
      const matched = Object.keys(commands).filter(c => c.startsWith(cmdQuery));
      if (matched.length === 1) {
        setInputValue(matched[0] + ' ');
      } else if (matched.length > 1) {
        addOutputLine(`\n${matched.join('   ')}`, 'text-dim');
      }
    } 
    else if (parts.length === 2 && ['cd', 'cat', 'ls'].includes(parts[0])) {
      // Autocomplete folder contents
      const fileQuery = parts[1].toLowerCase();
      const node = vfs[currentDirectory];
      if (node && node.children) {
        const matched = node.children.filter(c => c.toLowerCase().startsWith(fileQuery));
        if (matched.length === 1) {
          setInputValue(`${parts[0]} ${matched[0]}`);
        } else if (matched.length > 1) {
          addOutputLine(`\n${matched.join('   ')}`, 'text-dim');
        }
      }
    }
  };

  // Keyboard shortcut handlers
  const handleKeyDown = (e) => {
    // Focus terminal
    if (e.ctrlKey && e.key === '/') {
      e.preventDefault();
      inputRef.current?.focus();
    }
    
    // Command Palette shortcut
    if (e.ctrlKey && e.key === 'k') {
      e.preventDefault();
      setIsPaletteOpen(!isPaletteOpen);
      setPaletteSearch('');
      setPaletteIndex(0);
    }

    // Clear terminal shortcut
    if (e.ctrlKey && e.key === 'l') {
      e.preventDefault();
      clearOutput();
    }

    // Autocomplete on Tab
    if (e.key === 'Tab') {
      e.preventDefault();
      handleAutocomplete();
    }

    // Cancel current command / interactive state on Ctrl+C
    if (e.ctrlKey && e.key === 'c') {
      e.preventDefault();
      if (interactiveState) {
        addOutputLine(`\n^C (Command cancelled)`, 'text-error');
        setInteractiveState(null);
      } else if (timerActive) {
        addOutputLine(`\n^C (Timer stopped)`, 'text-error');
        setTimerActive(false);
      } else if (clockActive) {
        setClockActive(false);
        clearOutput();
        addOutputLine('Clock deactivated.', 'text-success');
      } else {
        addOutputLine(`\n${getPromptPrefix()}${inputValue}`, 'text-dim');
      }
      setInputValue('');
    }

    // History scroll Up
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (commandHistory.length === 0) return;
      const nextIdx = historyIndex + 1;
      if (nextIdx < commandHistory.length) {
        setHistoryIndex(nextIdx);
        setInputValue(commandHistory[commandHistory.length - 1 - nextIdx]);
      }
    }

    // History scroll Down
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIdx = historyIndex - 1;
      if (nextIdx >= 0) {
        setHistoryIndex(nextIdx);
        setInputValue(commandHistory[commandHistory.length - 1 - nextIdx]);
      } else {
        setHistoryIndex(-1);
        setInputValue('');
      }
    }
  };

  // Process input command
  const handleCommandSubmit = async (e) => {
    e.preventDefault();
    const commandText = inputValue.trim();
    setInputValue('');
    setHistoryIndex(-1);

    if (!commandText) return;

    // Record command history
    setCommandHistory(prev => [...prev, commandText]);

    // Render what was typed to the console
    addOutputLine(`${getPromptPrefix()}${commandText}`);

    // If clock mode is active, prevent standard command entry (must be exited with Ctrl+C)
    if (clockActive) {
      addOutputLine('Clock mode is active. Press Ctrl+C to exit.', 'text-dim');
      return;
    }

    // If an interactive prompt sequence is running, delegate input to it
    if (interactiveState) {
      handleInteractiveStep(commandText);
      return;
    }

    // Parse command name and arguments
    const parts = parseArgs(commandText);
    const cmdName = parts[0].toLowerCase();
    const args = parts.slice(1);

    const cmd = commands[cmdName];
    if (cmd) {
      try {
        const context = {
          currentUser,
          setCurrentUser,
          currentDirectory,
          setCurrentDirectory,
          vfs,
          createVirtualDir,
          createVirtualFile,
          addOutputLine,
          clearOutput,
          setInteractiveState,
          theme,
          setTheme,
          tasksList,
          notesList,
          projectsList,
          eventsList,
          notifications,
          isOnline,
          dbStats: getDbStats(),
          upcomingEvents: getUpcomingEvents(),
          queueOfflineChange,
          startTimer,
          startAsciiClock
        };
        await cmd.run(args, context);
      } catch (err) {
        addOutputLine(`Error: ${err.message}`, 'text-error');
      }
    } else {
      addOutputLine(`Command not found: "${cmdName}". Type "help" to see available commands.`, 'text-error');
    }
  };

  // Interactive Prompt Steps Machine
  const handleInteractiveStep = async (input) => {
    const { command, step, data } = interactiveState;
    
    // 1. LOGIN
    if (command === 'login') {
      if (step === 0) {
        setInteractiveState({ command: 'login', step: 1, data: { email: input } });
        addOutputLine('Enter password (characters will be hidden):');
      } else if (step === 1) {
        addOutputLine('Connecting to Firebase auth...', 'text-dim');
        try {
          await db.signInWithEmailAndPassword(db.auth, data.email, input);
          addOutputLine('Authentication Successful! Cloud Database Synced.', 'text-success');
        } catch (err) {
          addOutputLine(`Auth Failed: ${err.message}`, 'text-error');
        }
        setInteractiveState(null);
      }
    }
    
    // 2. REGISTER
    else if (command === 'register') {
      if (step === 0) {
        setInteractiveState({ command: 'register', step: 1, data: { email: input } });
        addOutputLine('Enter security password:');
      } else if (step === 1) {
        addOutputLine('Creating remote user account...', 'text-dim');
        try {
          await db.createUserWithEmailAndPassword(db.auth, data.email, input);
          addOutputLine('Registration Successful! Cloud Profile initialized.', 'text-success');
        } catch (err) {
          addOutputLine(`Registration Failed: ${err.message}`, 'text-error');
        }
        setInteractiveState(null);
      }
    }
    
    // 3. ADDTASK (Interactive Builder)
    else if (command === 'addtask') {
      if (step === 0) {
        setInteractiveState({ command: 'addtask', step: 1, data: { title: input } });
        addOutputLine('Enter task priority (high / medium / low) [default: medium]:');
      } else if (step === 1) {
        const priority = ['high', 'medium', 'low'].includes(input.toLowerCase()) ? input.toLowerCase() : 'medium';
        setInteractiveState({ command: 'addtask', step: 2, data: { ...data, priority } });
        addOutputLine('Enter task deadline (YYYY-MM-DD) or press Enter to skip:');
      } else if (step === 2) {
        const deadline = /^\d{4}-\d{2}-\d{2}$/.test(input) ? input : '';
        const taskData = {
          uid: currentUser.uid,
          title: data.title,
          completed: false,
          priority: data.priority,
          deadline,
          createdAt: new Date().toISOString()
        };
        try {
          await db.addDoc(db.collection(db.db, 'tasks'), taskData);
          addOutputLine('Task created successfully.', 'text-success');
        } catch (e) {
          queueOfflineChange('tasks', 'create', taskData);
          addOutputLine('Offline: Task saved to sync queue.', 'text-dim');
        }
        setInteractiveState(null);
      }
    }

    // 4. NOTE ADD
    else if (command === 'note_add') {
      if (step === 0) {
        setInteractiveState({ command: 'note_add', step: 1, data: { title: input } });
        addOutputLine('Enter note body/content:');
      } else if (step === 1) {
        const noteData = {
          uid: currentUser.uid,
          title: data.title,
          content: input,
          createdAt: new Date().toISOString()
        };
        try {
          await db.addDoc(db.collection(db.db, 'notes'), noteData);
          addOutputLine('Catatan ditambahkan.', 'text-success');
        } catch (e) {
          queueOfflineChange('notes', 'create', noteData);
          addOutputLine('Offline: Note saved to sync queue.', 'text-dim');
        }
        setInteractiveState(null);
      }
    }

    // 5. NOTE EDIT
    else if (command === 'note_edit') {
      try {
        const docRef = db.doc(db.db, 'notes', data.noteId);
        await db.updateDoc(docRef, { content: input });
        addOutputLine('Note content updated.', 'text-success');
      } catch (e) {
        queueOfflineChange('notes', data.noteId, { content: input });
        addOutputLine('Offline: Update queued.', 'text-dim');
      }
      setInteractiveState(null);
    }

    // 6. PROJECT ADD
    else if (command === 'project_add') {
      if (step === 0) {
        setInteractiveState({ command: 'project_add', step: 1, data: { name: input } });
        addOutputLine('Enter project target URL:');
      } else if (step === 1) {
        setInteractiveState({ command: 'project_add', step: 2, data: { ...data, url: input } });
        addOutputLine('Enter project description (optional):');
      } else if (step === 2) {
        const pData = {
          uid: currentUser.uid,
          name: data.name,
          url: data.url,
          description: input,
          createdAt: new Date().toISOString()
        };
        try {
          await db.addDoc(db.collection(db.db, 'projects'), pData);
          addOutputLine(`Project "${data.name}" added successfully.`, 'text-success');
        } catch (e) {
          queueOfflineChange('projects', 'create', pData);
          addOutputLine('Offline: Project queued.', 'text-dim');
        }
        setInteractiveState(null);
      }
    }

    // 7. EVENT ADD
    else if (command === 'event_add') {
      if (step === 0) {
        setInteractiveState({ command: 'event_add', step: 1, data: { title: input } });
        addOutputLine('Enter event date (YYYY-MM-DD):');
      } else if (step === 1) {
        setInteractiveState({ command: 'event_add', step: 2, data: { ...data, date: input } });
        addOutputLine('Enter event time (HH:MM):');
      } else if (step === 2) {
        const eData = {
          uid: currentUser.uid,
          title: data.title,
          date: data.date,
          time: input
        };
        try {
          await db.addDoc(db.collection(db.db, 'events'), eData);
          addOutputLine(`Event "${data.title}" scheduled successfully.`, 'text-success');
        } catch (e) {
          queueOfflineChange('events', 'create', eData);
          addOutputLine('Offline: Event queued.', 'text-dim');
        }
        setInteractiveState(null);
      }
    }
  };

  const getPromptPrefix = () => {
    const user = currentUser ? (currentUser.displayName || currentUser.email.split('@')[0]) : 'guest';
    const cleanDir = currentDirectory === '/home' ? '~' : currentDirectory.replace('/home', '~');
    return `${user}@iki:${cleanDir}$ `;
  };

  // Command Palette select handler
  const handlePaletteSelect = (cmdName) => {
    setIsPaletteOpen(false);
    setInputValue(cmdName + ' ');
    inputRef.current?.focus();
  };

  // Focus input on click anywhere on screen
  const handleContainerClick = () => {
    inputRef.current?.focus();
  };

  const getFilteredCommands = () => {
    return Object.keys(commands).filter(cmd => 
      cmd.toLowerCase().includes(paletteSearch.toLowerCase())
    );
  };

  return (
    <div 
      className={`theme-${theme}`} 
      onKeyDown={handleKeyDown} 
      onClick={handleContainerClick}
      ref={containerRef}
    >
      <div className="terminal-container">
        
        {/* Startup Initializer Screen */}
        {isInitializing ? (
          <div className="startup-screen">
            <pre className="startup-logo">
{`██████╗ ██╗  ██╗██╗
██╔══██╗██║ ██╔╝██║
██████╔╝█████╔╝ ██║
██╔══██╗██╔═██╗ ██║
██║  ██║██║  ██╗██║
╚═╝  ╚═╝╚═╝  ╚═╝╚═╝`}
            </pre>
            <div className="text-bold">IKI TERMINAL</div>
            <div style={{ marginTop: '30px', textAlign: 'left', minWidth: '300px' }}>
              {initLogs.map((log, idx) => (
                <div key={idx} className="output-line text-success">
                  {log}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* Realtime Powerline Status Bar */}
            <div className="status-bar">
              <div className="status-bar-section">
                <span className="status-item text-bold status-accent">IKI TERMINAL</span>
                <span>|</span>
                <span className="status-item">
                  Cloud: <span className={db.isFirebaseConfigured ? "text-success" : "text-dim"}>{db.isFirebaseConfigured ? "Connected ✓" : "Sandbox ✓"}</span>
                </span>
                <span>|</span>
                <span className="status-item">
                  Net: <span className={isOnline ? "text-success" : "text-error"}>{isOnline ? "Online ✓" : "Offline ⚠️"}</span>
                </span>
              </div>
              
              <div className="status-bar-section">
                <span className="status-item">
                  Theme: <span className="status-accent text-bold">{theme.toUpperCase()}</span>
                </span>
                <span>|</span>
                <span>{statusBarTime.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                <span>|</span>
                <span className="text-bold">{statusBarTime.toLocaleTimeString('en-US', { hour12: false })} WIB</span>
              </div>
            </div>

            {/* Terminal History Output */}
            <div className="terminal-outputs">
              {outputLines.map((line) => (
                <div key={line.id} className={`output-line ${line.className}`}>
                  {line.text}
                </div>
              ))}
            </div>

            {/* ASCII CLOCK DISPLAY MODE */}
            {clockActive && (
              <div className="ascii-clock-container">
                <pre style={{ margin: 0, padding: 0 }}>
                  {getAsciiClock(
                    String(clockTime.getHours()).padStart(2, '0'),
                    String(clockTime.getMinutes()).padStart(2, '0'),
                    String(clockTime.getSeconds()).padStart(2, '0')
                  )}
                </pre>
                <div className="text-dim" style={{ marginTop: '10px' }}>
                  Live System Time. Press Ctrl+C to terminate clock display.
                </div>
              </div>
            )}

            {/* COUNTDOWN TIMER DISPLAY MODE */}
            {timerActive && (
              <div className="output-line text-success text-bold">
                ⏰ Timer running: {timerSeconds} seconds remaining... (Press Ctrl+C to stop)
              </div>
            )}

            {/* Prompt input row */}
            {!clockActive && (
              <form onSubmit={handleCommandSubmit} className="prompt-line">
                <span className="prompt-prefix">
                  {interactiveState 
                    ? `[${interactiveState.command}]> ` 
                    : getPromptPrefix()}
                </span>
                
                <div className="prompt-input-container">
                  {/* Real visible input with theme-colored block caret */}
                  <input
                    ref={inputRef}
                    type={interactiveState?.command === 'login' && interactiveState?.step === 1 ? "password" : "text"}
                    className="prompt-input"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    autoFocus
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck="false"
                  />
                </div>
              </form>
            )}
            
            <div ref={terminalEndRef} />
          </>
        )}

        {/* Command Palette Overlay */}
        {isPaletteOpen && (
          <div className="cmd-palette-overlay" onClick={() => setIsPaletteOpen(false)}>
            <div className="cmd-palette" onClick={(e) => e.stopPropagation()}>
              <input
                className="cmd-palette-input"
                type="text"
                placeholder="Search commands..."
                value={paletteSearch}
                onChange={(e) => {
                  setPaletteSearch(e.target.value);
                  setPaletteIndex(0);
                }}
                autoFocus
              />
              <ul className="cmd-palette-list">
                {getFilteredCommands().map((cmd, idx) => (
                  <li 
                    key={cmd}
                    className={`cmd-palette-item ${idx === paletteIndex ? 'active' : ''}`}
                    onClick={() => handlePaletteSelect(cmd)}
                  >
                    <span>{cmd}</span>
                    <span className="cmd-palette-desc">{commands[cmd].description}</span>
                  </li>
                ))}
                {getFilteredCommands().length === 0 && (
                  <div style={{ padding: '10px', textAlign: 'center' }}>No matching commands.</div>
                )}
              </ul>
              <div style={{ fontSize: '12px', marginTop: '10px', textAlign: 'right' }} className="text-dim">
                Press ESC or Ctrl+K to close.
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

export default App;
