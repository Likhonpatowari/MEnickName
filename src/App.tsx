import React, { useState, useEffect } from 'react';
import { db, auth, loginWithGoogle, logout } from './lib/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc, setDoc, query, collection, orderBy, onSnapshot, serverTimestamp, deleteDoc, getDocs } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Trophy, 
  User as UserIcon, 
  LogOut, 
  Send, 
  ShieldCheck, 
  Download, 
  Trash2, 
  CheckCircle2, 
  AlertCircle,
  Crown,
  Share2,
  RefreshCw,
  Search,
  Copy
} from 'lucide-react';
import { cn } from './lib/utils';

// --- Types ---
interface NicknameEntry {
  uid: string;
  email: string;
  nickname: string;
  displayName: string;
  createdAt: any;
}

// --- Constants ---
const ADMIN_EMAIL = 'likhonpatowari2@gmail.com';
const FUN_MESSAGES = [
  "এই নামে তুই এখন batch legend 🤣",
  "এই নাম শুনে সবাই ডাকতে থাকবে 😆",
  "ভাই, এই নামটা কিন্তু next level 😏",
  "RUET-এর বাতাস তোর নামে কাঁপবে 🌪️",
  "তোর নিকনেম এখন ইতিহাসে লেখা থাকলো 📜"
];

const BANNED_WORDS = ['badword1', 'badword2']; // Simple placeholder for filters

// --- Components ---

const FunMeter = ({ percentage }: { percentage: number }) => {
  let label = "সাধারণ মানুষ 😐";
  let level = "LEVEL: NORMAL";
  
  if (percentage >= 30 && percentage < 70) {
    label = "ভালই চালু 😎";
    level = "LEVEL: PRO";
  } else if (percentage >= 70) {
    label = "পুরা legend 🔥";
    level = "LEVEL: LEGEND";
  }

  return (
    <div className="bg-white/10 backdrop-blur-md rounded-[32px] p-6 border border-white/20">
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-black uppercase tracking-wider text-xs text-white/80">Nickname Fun Meter</h3>
        <span className="bg-yellow-400 text-indigo-900 px-3 py-1 rounded-full text-[10px] font-black">{level}</span>
      </div>
      <div className="relative h-4 bg-white/20 rounded-full overflow-hidden mb-3">
        <motion.div 
          initial={{ width: 0 }}
          animate={{ width: `${percentage}%` }}
          className="absolute left-0 top-0 h-full bg-gradient-to-r from-yellow-400 to-orange-500 transition-all duration-1000"
        />
      </div>
      <p className="text-center font-bold text-white uppercase text-sm">
        "{label}" — {percentage}% Legend 🔥
      </p>
    </div>
  );
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [nickname, setNickname] = useState('');
  const [myEntry, setMyEntry] = useState<NicknameEntry | null>(null);
  const [allEntries, setAllEntries] = useState<NicknameEntry[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [view, setView] = useState<'home' | 'leaderboard' | 'admin'>('home');
  const [displayMode, setDisplayMode] = useState<'grid' | 'list'>('grid');
  const [funPercentage, setFunPercentage] = useState(0);
  const [funMessage, setFunMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Connection Test
  useEffect(() => {
    const testConnection = async () => {
      try {
        const { doc, getDocFromServer } = await import('firebase/firestore');
        await getDocFromServer(doc(db, '_connection_test_', 'ping'));
      } catch (error: any) {
        if (error.message?.includes('offline')) {
          console.error("Firestore is offline. Check configuration.");
        }
      }
    };
    testConnection();
  }, []);

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
      if (u) {
        setIsAdmin(u.email === ADMIN_EMAIL);
        fetchMyEntry(u.uid);
      } else {
        setMyEntry(null);
        setIsAdmin(false);
      }
    });
    return unsubscribe;
  }, []);

  // Nicknames Listener
  useEffect(() => {
    const q = query(collection(db, 'nicknames'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
        const data = snapshot.docs.map(doc => ({ ...doc.data() } as NicknameEntry));
        setAllEntries(data);
        
        // Auto-sync my entry if logged in
        if (auth.currentUser) {
          const mine = data.find(e => e.uid === auth.currentUser?.uid);
          if (mine) {
            setMyEntry(mine);
            const hash = mine.uid.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
            setFunPercentage(hash % 101);
            setFunMessage(FUN_MESSAGES[hash % FUN_MESSAGES.length]);
          } else {
            setMyEntry(null);
          }
        }
      },
      (error) => {
        console.warn("Firestore listener restricted:", error.message);
      }
    );
    return unsubscribe;
  }, [user]);

  const fetchMyEntry = async (uid: string) => {
    // This is now partially handled by the onSnapshot listener, 
    // but keep it for initial fast load if needed.
    const docRef = doc(db, 'nicknames', uid);
    try {
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const data = docSnap.data() as NicknameEntry;
        setMyEntry(data);
        const hash = uid.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
        setFunPercentage(hash % 101);
        setFunMessage(FUN_MESSAGES[hash % FUN_MESSAGES.length]);
      }
    } catch (err) {
      console.warn("Fetching initial entry failed:", err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !nickname.trim() || nickname.length > 20 || submitting) return;

    const lowerNickname = nickname.toLowerCase();
    if (BANNED_WORDS.some(word => lowerNickname.includes(word))) {
      alert("Please use a clean nickname! 😅");
      return;
    }

    setSubmitting(true);
    try {
      const entryData: NicknameEntry = {
        uid: user.uid,
        email: user.email || '',
        nickname: nickname.trim(),
        displayName: user.displayName || 'Anonymous',
        createdAt: serverTimestamp()
      };

      await setDoc(doc(db, 'nicknames', user.uid), entryData);
      
      const hash = user.uid.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
      setFunPercentage(hash % 101);
      setFunMessage(FUN_MESSAGES[hash % FUN_MESSAGES.length]);
      setMyEntry(entryData);
    } catch (err) {
      console.error(err);
      alert("Submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const copyToClipboard = () => {
    const listText = filteredEntries.map((e, i) => `${i + 1}. ${e.nickname}`).join('\n');
    navigator.clipboard.writeText(listText);
    alert("সবগুলো নাম কপি করা হয়েছে! ✅");
  };

  const deleteEntry = async (uid: string) => {
    if (!isAdmin) return;
    if (!window.confirm("Are you sure you want to delete this entry?")) return;
    try {
      await deleteDoc(doc(db, 'nicknames', uid));
    } catch (err) {
      alert("Delete failed.");
    }
  };

  const filteredEntries = allEntries.filter(e => 
    e.nickname.toLowerCase().includes(searchTerm.toLowerCase()) ||
    e.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-white">
        <RefreshCw className="w-8 h-8 animate-spin text-white" />
      </div>
    );
  }

  return (
    <div className="min-h-screen p-4 sm:p-8 flex flex-col font-sans text-white max-w-[1440px] mx-auto">
      {/* Navbar */}
      <nav className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-12">
        <div className="flex items-center gap-3 bg-white/20 backdrop-blur-md px-6 py-3 rounded-full border border-white/30 cursor-pointer hover:bg-white/30 transition-all" onClick={() => setView('home')}>
          <span className="text-2xl">🎯</span>
          <h1 className="text-xl font-black tracking-tight uppercase">RUET ME Nickname Collector</h1>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="bg-white/10 p-1 rounded-full flex gap-1">
            <button 
              onClick={() => setDisplayMode('grid')}
              className={cn(
                "px-4 py-1.5 rounded-full text-[10px] font-black uppercase transition-all",
                displayMode === 'grid' ? "bg-yellow-400 text-indigo-900" : "text-white/60 hover:text-white"
              )}
            >
              Grid View
            </button>
            <button 
              onClick={() => setDisplayMode('list')}
              className={cn(
                "px-4 py-1.5 rounded-full text-[10px] font-black uppercase transition-all",
                displayMode === 'list' ? "bg-yellow-400 text-indigo-900" : "text-white/60 hover:text-white"
              )}
            >
              List Mode
            </button>
          </div>

          {user ? (
            <div className="flex items-center gap-3 bg-white px-5 py-2.5 rounded-full text-indigo-900 shadow-xl border border-white">
              <div className="w-8 h-8 bg-indigo-100 rounded-full flex items-center justify-center font-bold text-indigo-600">
                {user.displayName?.charAt(0) || 'U'}
              </div>
              <div className="text-left hidden md:block">
                <p className="text-sm font-black leading-none truncate max-w-[100px]">{user.displayName || 'User'}</p>
                <p className="text-[10px] font-bold opacity-60 truncate max-w-[100px]">{user.email}</p>
              </div>
              <button onClick={logout} title="Logout" className="ml-2 p-1 hover:bg-indigo-50 rounded-full text-indigo-400 hover:text-indigo-600 transition-colors">
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button onClick={loginWithGoogle} className="bg-white text-indigo-600 px-6 py-2.5 rounded-full font-black text-sm shadow-xl hover:scale-105 active:scale-95 transition-all">
              Login with Google
            </button>
          )}
        </div>
      </nav>

      {/* Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 flex-grow">
        {/* Left Col: Submission & Meta */}
        <div className="lg:col-span-5 flex flex-col gap-8">
          <motion.div 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="bg-white rounded-[32px] p-8 text-indigo-950 shadow-2xl relative overflow-hidden flex flex-col"
          >
            <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
              <UserIcon size={160} />
            </div>
            
            <h2 className="text-3xl font-black mb-6 leading-tight uppercase tracking-tighter">Choose Your Legacy ⚡</h2>
            
            {!user ? (
               <div className="space-y-4 py-8 text-center bg-indigo-50/50 rounded-3xl border-2 border-dashed border-indigo-100">
                <AlertCircle className="w-12 h-12 text-indigo-300 mx-auto" />
                <p className="font-bold text-indigo-600 uppercase tracking-widest text-xs">Access Restricted</p>
                <h3 className="text-xl font-black">Login to submit</h3>
               </div>
            ) : myEntry ? (
              <div className="space-y-6">
                <div className="bg-green-50 border-2 border-green-200 rounded-3xl p-6 text-center">
                   <div className="w-12 h-12 bg-green-500 rounded-full flex items-center justify-center mx-auto mb-4 border-4 border-white shadow-lg">
                    <CheckCircle2 className="text-white w-6 h-6" />
                   </div>
                   <p className="text-green-600 font-bold uppercase text-[10px] tracking-widest mb-1">Your Submission</p>
                   <h3 className="text-3xl font-black text-indigo-950 italic mb-2">"{myEntry.nickname}"</h3>
                   <p className="text-slate-500 text-xs font-bold leading-relaxed px-4">
                     👉 তোর নিকনেম এখন RUET ME database-এ permanently save হয়ে গেছে 😎
                   </p>
                </div>

                <div className="p-4 bg-indigo-900 rounded-2xl text-white">
                   <p className="text-[10px] font-black uppercase tracking-widest opacity-60 mb-1">Fun Status</p>
                   <p className="font-bold text-yellow-400 italic">"{funMessage}"</p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="relative">
                  <input 
                    type="text" 
                    placeholder="Enter your nickname..." 
                    className="w-full bg-slate-100 border-2 border-slate-200 rounded-2xl px-6 py-4 text-xl font-black text-indigo-950 focus:outline-none focus:border-indigo-500 transition-colors placeholder:text-slate-400" 
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    maxLength={20}
                    required
                  />
                  <span className="absolute right-4 top-4 text-[10px] font-black text-slate-400 uppercase">{nickname.length}/20</span>
                </div>
                <button type="submit" disabled={submitting} className="btn-3d-yellow w-full disabled:opacity-50">
                  {submitting ? 'SUBMITTING...' : 'SUBMIT NICKNAME 🚀'}
                </button>
              </form>
            )}

            <div className="mt-8 pt-8 border-t border-slate-100 flex items-center justify-between text-indigo-400 font-black text-[10px] uppercase tracking-widest">
              <span className="flex items-center gap-1"><ShieldCheck size={12} /> SECURE</span>
              <span className="flex items-center gap-1 cursor-pointer hover:text-indigo-600" onClick={() => setView('leaderboard')}>Check Dash →</span>
            </div>
          </motion.div>

          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            <FunMeter percentage={funPercentage} />
          </motion.div>
        </div>

        {/* Right Col: Leaderboard */}
        <div className="lg:col-span-7 flex flex-col">
          <motion.div 
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="glass-panel flex flex-col h-full overflow-hidden"
          >
            {/* Header */}
            <div className="p-6 border-b border-white/10 flex flex-col sm:flex-row justify-between items-center bg-white/5 gap-4">
              <div>
                <h3 className="text-2xl font-black uppercase italic tracking-tight">
                  LIVE DASHBOARD 🏆
                </h3>
                <div className="flex items-center gap-2 mt-1">
                  <p className="text-xs font-bold opacity-60 uppercase tracking-widest">
                    Total: {allEntries.length} Submitted
                  </p>
                  {displayMode === 'list' && (
                    <button onClick={copyToClipboard} className="bg-white/10 hover:bg-white/20 text-[10px] font-black px-2 py-1 rounded-md transition-all flex items-center gap-1">
                      <Copy size={10} /> COPY TEXT
                    </button>
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3 h-3 text-white/40" />
                  <input 
                    type="text" 
                    placeholder="Search..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="bg-white/5 border border-white/10 rounded-xl pl-9 pr-4 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-yellow-400 w-32 sm:w-48"
                  />
                </div>
              </div>
            </div>

            {/* Content View */}
            <div className="flex-grow overflow-auto p-6 scrollbar-hide">
              {displayMode === 'grid' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 h-full content-start pb-8">
                  <AnimatePresence mode="popLayout">
                    {filteredEntries.map((e, idx) => (
                      <motion.div 
                        layout
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        key={e.uid} 
                        className={cn(
                          "bg-white/10 p-5 rounded-2xl flex items-center justify-between border border-white/10 hover:bg-white/20 transition-all group",
                          e.uid === user?.uid && "border-yellow-400 bg-yellow-400/10"
                        )}
                      >
                        <div className="flex items-center gap-4">
                          <div className="text-2xl group-hover:scale-110 transition-transform">
                            {idx % 5 === 0 ? '🔩' : idx % 5 === 1 ? '⚙️' : idx % 5 === 2 ? '🛠️' : idx % 5 === 3 ? '🚗' : '📐'}
                          </div>
                          <div>
                            <p className="font-black text-lg group-hover:text-yellow-400 transition-colors uppercase italic truncate max-w-[150px]">
                              {e.nickname}
                            </p>
                            <p className="text-[10px] font-bold opacity-40 tracking-widest truncate">
                              {e.email.split('@')[0].slice(0, 3)}***@{e.email.split('@')[1]}
                            </p>
                          </div>
                        </div>
                        
                        {isAdmin && (
                          <button onClick={() => deleteEntry(e.uid)} className="p-2 text-white/20 hover:text-red-400 transition-colors opacity-0 group-hover:opacity-100">
                            <Trash2 size={14} />
                          </button>
                        )}

                        {e.uid === user?.uid && (
                          <div className="bg-yellow-400 p-1 rounded-full text-indigo-900">
                            <CheckCircle2 size={10} />
                          </div>
                        )}
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              ) : (
                <div className="bg-white/5 rounded-2xl p-6 border border-white/10 h-full overflow-auto font-mono text-sm leading-loose select-all">
                  <div className="mb-4 text-xs font-black opacity-30 uppercase tracking-[0.3em]">Select and Copy this list</div>
                  <div className="space-y-1">
                    {filteredEntries.map((e, idx) => (
                      <div key={e.uid} className="hover:text-yellow-400 transition-colors">
                        <span className="opacity-40">{String(idx + 1).padStart(2, '0')}.</span> {e.nickname}
                      </div>
                    ))}
                    {filteredEntries.length === 0 && <p className="opacity-20 italic">No entries yet...</p>}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      </div>

      {/* Footer */}
      <footer className="mt-12 py-6 border-t border-white/10 flex flex-col sm:flex-row justify-between items-center text-[10px] font-black tracking-[0.2em] opacity-60 uppercase gap-4">
        <div>RUET MECHANICAL ENGINEERING © {new Date().getFullYear()}</div>
        <div className="flex flex-wrap justify-center gap-6">
          <span className="flex items-center gap-1">Live Submissions Active 🟢</span>
          <span className="text-yellow-400">ME 20 SERIES LEGACY</span>
        </div>
      </footer>
    </div>
  );
}

