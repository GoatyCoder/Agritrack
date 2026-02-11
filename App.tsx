import React, { useState, useEffect, useMemo } from 'react';
import { 
  AppState, Turno, SessioneLinea, 
  Pedana, Scarto, LineaName 
} from './types';
import { INITIAL_ARTICOLI, INITIAL_SIGLE_LOTTO, INITIAL_IMBALLI, INITIAL_PRODOTTI, INITIAL_VARIETA } from './constants';
import SessionCard from './components/SessionCard';
import PedanaModal from './components/PedanaModal';
import ScartoModal from './components/ScartoModal';
import ReportDashboard from './components/ReportDashboard';
import SettingsDashboard from './components/SettingsDashboard';
import SmartSelect from './components/SmartSelect';
import { LayoutDashboard, Factory, History, Plus, LogOut, FileText, Settings, PlayCircle, RefreshCw, Archive, Play, X, AlertTriangle, CheckSquare, Square, Activity, Pencil, StickyNote, ArrowUp, ArrowDown, Filter, XCircle, Clock, RotateCcw } from 'lucide-react';
import { useDialog } from './components/DialogContext';
import { formatTime, formatDateTime, updateIsoTime } from './utils';

const App: React.FC = () => {
  const { showAlert, showConfirm } = useDialog();

  // --- State ---
  const [view, setView] = useState<'HOME' | 'MONITOR' | 'REPORT' | 'SETTINGS'>('HOME');
  const [state, setState] = useState<AppState>(() => {
    const saved = localStorage.getItem('agritrack_state');
    if (saved) return JSON.parse(saved);
    
    return { 
      turni: [], 
      sessioni: [], 
      pedane: [], 
      scarti: [],
      prodotti: INITIAL_PRODOTTI,
      varieta: INITIAL_VARIETA,
      articoli: INITIAL_ARTICOLI,
      sigleLotto: INITIAL_SIGLE_LOTTO,
      imballi: INITIAL_IMBALLI
    };
  });
  
  const [activeTurnoId, setActiveTurnoId] = useState<string | null>(null);
  
  // Modal States
  const [isPedanaModalOpen, setIsPedanaModalOpen] = useState(false);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [isScartoModalOpen, setIsScartoModalOpen] = useState(false);

  // New Session Form State
  const [isNewSessionMode, setIsNewSessionMode] = useState(false);
  const [newSessionData, setNewSessionData] = useState({
    linea: LineaName.L1,
    articoloId: '',
    siglaLottoId: '',
    dataIngresso: new Date().toISOString().split('T')[0]
  });

  // Edit Session State (Modal)
  const [isEditSessionMode, setIsEditSessionMode] = useState(false);
  const [editingSession, setEditingSession] = useState<SessioneLinea | null>(null);
  const [editSessionData, setEditSessionData] = useState({
    articoloId: '',
    siglaLottoId: '',
    dataIngresso: '',
    note: ''
  });

  // Inline Edit State (Table Time & Note)
  const [editingCell, setEditingCell] = useState<{ sessionId: string, field: 'inizio' | 'fine' | 'note' } | null>(null);

  // --- Table Sorting & Filtering State ---
  const [showFilters, setShowFilters] = useState(false);
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>({ key: 'inizio', direction: 'desc' });
  
  // Basic Text Filters
  const [filters, setFilters] = useState({
    linea: '',
    articolo: '',
    lotto: '',
    stato: '',
    note: ''
  });

  // Advanced Time Filter
  const [timeFilter, setTimeFilter] = useState<{
    mode: 'AFTER' | 'BEFORE' | 'RANGE';
    start: string;
    end: string;
  }>({
    mode: 'AFTER',
    start: '',
    end: ''
  });

  // --- UNIFIED CONFLICT HANDLING STATE ---
  const [pendingSession, setPendingSession] = useState<SessioneLinea | null>(null);
  const [conflictingSessions, setConflictingSessions] = useState<SessioneLinea[]>([]);
  const [selectedConflictsToClose, setSelectedConflictsToClose] = useState<string[]>([]);

  // Change Lotto State
  const [sessionToSwitchLotto, setSessionToSwitchLotto] = useState<SessioneLinea | null>(null);
  const [switchLottoData, setSwitchLottoData] = useState({
    siglaLottoId: '',
    dataIngresso: new Date().toISOString().split('T')[0]
  });

  // Restore active turno on load
  useEffect(() => {
    const active = state.turni.find(t => t.status === 'APERTO');
    if (active) {
        setActiveTurnoId(active.id);
        setView('MONITOR');
    }
  }, []);

  // Persist State
  useEffect(() => {
    localStorage.setItem('agritrack_state', JSON.stringify(state));
  }, [state]);

  // --- Computed ---
  const activeTurno = state.turni.find(t => t.id === activeTurnoId);
  const activeSessions = state.sessioni.filter(s => s.turnoId === activeTurnoId && !s.fine);
  
  // Base history data
  const shiftSessionsHistoryRaw = state.sessioni
    .filter(s => s.turnoId === activeTurnoId);

  // Filtered & Sorted History Data
  const processedSessions = useMemo(() => {
    // 1. Enrich data for sorting/filtering
    let data = shiftSessionsHistoryRaw.map(s => ({
      ...s,
      articoloNome: state.articoli.find(a => a.id === s.articoloId)?.nome || '',
      lottoCodice: state.sigleLotto.find(l => l.id === s.siglaLottoId)?.code || '',
      stato: s.fine ? 'CHIUSA' : 'ATTIVA'
    }));

    // 2. Apply Filters
    // Text Filters
    if (filters.linea) data = data.filter(s => s.linea === filters.linea);
    if (filters.articolo) data = data.filter(s => s.articoloNome.toLowerCase().includes(filters.articolo.toLowerCase()));
    if (filters.lotto) data = data.filter(s => s.lottoCodice.toLowerCase().includes(filters.lotto.toLowerCase()));
    if (filters.stato) data = data.filter(s => s.stato === filters.stato);
    if (filters.note) data = data.filter(s => (s.note || '').toLowerCase().includes(filters.note.toLowerCase()));
    
    // Time Filter
    if (timeFilter.start) {
        data = data.filter(s => {
            // Simple string comparison for HH:mm (Works for same-day shifts, edge cases on midnight crossing handled simply here)
            const sessionTime = new Date(s.inizio).toLocaleTimeString('it-IT', {hour: '2-digit', minute:'2-digit'});
            
            if (timeFilter.mode === 'AFTER') return sessionTime >= timeFilter.start;
            if (timeFilter.mode === 'BEFORE') return sessionTime <= timeFilter.start;
            if (timeFilter.mode === 'RANGE') {
                if (!timeFilter.end) return sessionTime >= timeFilter.start; // Treat as AFTER if end missing
                return sessionTime >= timeFilter.start && sessionTime <= timeFilter.end;
            }
            return true;
        });
    }

    // 3. Apply Sorting
    if (sortConfig) {
      data.sort((a, b) => {
        // @ts-ignore
        const valA = a[sortConfig.key];
        // @ts-ignore
        const valB = b[sortConfig.key];

        if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
        if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return data;
  }, [shiftSessionsHistoryRaw, state.articoli, state.sigleLotto, filters, sortConfig, timeFilter]);

  const hasActiveFilters = Object.values(filters).some(val => val !== '') || !!timeFilter.start;

  // Filter Articles based on selected Lotto (New Session)
  const selectedLotto = state.sigleLotto.find(s => s.id === newSessionData.siglaLottoId);
  const selectedLottoVarieta = selectedLotto ? state.varieta.find(v => v.id === selectedLotto.varietaId) : null;
  
  const filteredArticoli = state.articoli.filter(art => {
      if (!art.prodottoId) return true;
      if (!selectedLottoVarieta) return false;
      if (art.prodottoId !== selectedLottoVarieta.prodottoId) return false;
      if (art.varietaId && art.varietaId !== selectedLottoVarieta.id) return false;
      if (art.categoria && art.categoria !== selectedLottoVarieta.categoria) return false;
      return true;
  });

  // Filter Articles for EDIT Mode (less restrictive or same logic as new session)
  // We use the currently selected Lotto in Edit Form to filter
  const selectedEditLotto = state.sigleLotto.find(s => s.id === editSessionData.siglaLottoId);
  const selectedEditLottoVarieta = selectedEditLotto ? state.varieta.find(v => v.id === selectedEditLotto.varietaId) : null;
  const filteredEditArticoli = state.articoli.filter(art => {
       if (!art.prodottoId) return true;
       // If no lotto selected yet, show generic
       if (!selectedEditLottoVarieta) return true; 

       if (art.prodottoId !== selectedEditLottoVarieta.prodottoId) return false;
       if (art.varietaId && art.varietaId !== selectedEditLottoVarieta.id) return false;
       if (art.categoria && art.categoria !== selectedEditLottoVarieta.categoria) return false;
       return true;
  });

  const lottoOptions = state.sigleLotto.map(s => ({
      ...s,
      codice: s.code,
      nome: `${s.produttore} (${s.campo})`
  }));

  const switchLottoOptions = useMemo(() => {
    if (!sessionToSwitchLotto) return [];
    const currentArticle = state.articoli.find(a => a.id === sessionToSwitchLotto.articoloId);
    if (!currentArticle) return lottoOptions;

    return state.sigleLotto.filter(lotto => {
        const variety = state.varieta.find(v => v.id === lotto.varietaId);
        if (!variety) return false;
        if (currentArticle.prodottoId && variety.prodottoId !== currentArticle.prodottoId) return false;
        if (currentArticle.varietaId && lotto.varietaId !== currentArticle.varietaId) return false;
        if (currentArticle.categoria && variety.categoria !== currentArticle.categoria) return false;
        return true;
    }).map(s => ({
      ...s,
      codice: s.code,
      nome: `${s.produttore} (${s.campo})`
    }));
  }, [sessionToSwitchLotto, state.sigleLotto, state.varieta, state.articoli, lottoOptions]);


  // --- Handlers ---

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };
  
  const resetSort = () => {
      setSortConfig(null);
  };

  const clearFilters = () => {
      setFilters({
        linea: '',
        articolo: '',
        lotto: '',
        stato: '',
        note: ''
      });
      setTimeFilter({ mode: 'AFTER', start: '', end: '' });
  };

  const handleStartTurno = () => {
    const newTurno: Turno = {
      id: crypto.randomUUID(),
      inizio: new Date().toISOString(),
      operatore: 'Op. Principale',
      status: 'APERTO'
    };
    setState(prev => ({ ...prev, turni: [...prev.turni, newTurno] }));
    setActiveTurnoId(newTurno.id);
    setView('MONITOR');
  };

  // Common function to check conflicts and prepare start
  const checkConflictsAndPrepareStart = (proposedSession: SessioneLinea) => {
    const overlaps = activeSessions.filter(s => s.linea === proposedSession.linea);
    
    if (overlaps.length > 0) {
        setPendingSession(proposedSession);
        setConflictingSessions(overlaps);
        setSelectedConflictsToClose(overlaps.map(o => o.id)); 
        return; 
    }
    
    executeStartSession(proposedSession, []);
  };

  const handleStartSession = async () => {
    if (!newSessionData.articoloId || !newSessionData.siglaLottoId || !newSessionData.dataIngresso) {
        await showAlert({
            title: 'Dati Mancanti',
            message: 'Per favore completa tutti i campi (Linea, Lotto, Articolo, Data Ingresso).',
            variant: 'DANGER'
        });
        return;
    }

    const proposedSession: SessioneLinea = {
        id: crypto.randomUUID(),
        turnoId: activeTurnoId!,
        linea: newSessionData.linea,
        articoloId: newSessionData.articoloId,
        siglaLottoId: newSessionData.siglaLottoId,
        dataIngresso: newSessionData.dataIngresso,
        inizio: new Date().toISOString(),
        warningSovrapposizione: false,
        note: ''
    };

    checkConflictsAndPrepareStart(proposedSession);
  };

  const handleResumeSession = (session: SessioneLinea) => {
    const proposedSession: SessioneLinea = {
        ...session,
        id: crypto.randomUUID(),
        turnoId: activeTurnoId!,
        inizio: new Date().toISOString(),
        fine: undefined,
        warningSovrapposizione: false
    };

    checkConflictsAndPrepareStart(proposedSession);
  };

  const executeStartSession = (sessionToStart: SessioneLinea, idsToClose: string[]) => {
    const now = new Date().toISOString();
    const isOverlap = conflictingSessions.length > 0 && idsToClose.length < conflictingSessions.length;

    setState(prev => {
        let updatedSessions = [...prev.sessioni];
        if (idsToClose.length > 0) {
            updatedSessions = updatedSessions.map(s => idsToClose.includes(s.id) ? { ...s, fine: now } : s);
        }
        const finalSession = { 
            ...sessionToStart, 
            warningSovrapposizione: isOverlap,
            inizio: now 
        };
        updatedSessions.push(finalSession);
        return { ...prev, sessioni: updatedSessions };
    });

    setPendingSession(null);
    setConflictingSessions([]);
    setSelectedConflictsToClose([]);
    setIsNewSessionMode(false);
    setNewSessionData(prev => ({ ...prev, articoloId: '', siglaLottoId: '' }));
  };

  const handleCloseSession = async (sessionId: string) => {
    const confirmed = await showConfirm({
        title: 'Chiudi Sessione',
        message: 'Sei sicuro di voler terminare questa sessione di lavorazione?',
        variant: 'INFO',
        confirmText: 'Sì, Chiudi'
    });
    
    if(!confirmed) return;

    setState(prev => ({
        ...prev,
        sessioni: prev.sessioni.map(s => s.id === sessionId ? { ...s, fine: new Date().toISOString() } : s)
    }));
  };

  // --- INLINE EDIT HANDLERS ---
  const handleUpdateSessionTime = (sessionId: string, field: 'inizio' | 'fine', newValHHMM: string) => {
      setState(prev => ({
          ...prev,
          sessioni: prev.sessioni.map(s => {
              if (s.id !== sessionId) return s;
              
              const currentIso = field === 'inizio' ? s.inizio : s.fine;
              if (!currentIso) return s; // Should not happen for active/closed logic

              const newIso = updateIsoTime(currentIso, newValHHMM);

              return { ...s, [field]: newIso };
          })
      }));
      setEditingCell(null);
  };

  const handleUpdateSessionNote = (sessionId: string, newNote: string) => {
    setState(prev => ({
        ...prev,
        sessioni: prev.sessioni.map(s => s.id === sessionId ? { ...s, note: newNote } : s)
    }));
    setEditingCell(null);
  };

  // --- EDIT SESSION LOGIC (MODAL) ---
  const handleEditSession = (session: SessioneLinea) => {
      setEditingSession(session);
      setEditSessionData({
          articoloId: session.articoloId,
          siglaLottoId: session.siglaLottoId,
          dataIngresso: session.dataIngresso,
          note: session.note || ''
      });
      setIsEditSessionMode(true);
  };

  const handleSaveSessionChanges = async () => {
      if(!editingSession) return;

      // Detect if critical fields changed
      const hasChanges = 
          editingSession.articoloId !== editSessionData.articoloId || 
          editingSession.siglaLottoId !== editSessionData.siglaLottoId;

      const linkedPedane = state.pedane.filter(p => p.sessioneId === editingSession.id);
      let propagateToPedane = false;

      if (hasChanges && linkedPedane.length > 0) {
          propagateToPedane = await showConfirm({
              title: 'Propagare Modifiche?',
              message: `Hai modificato Articolo o Lotto. Vuoi aggiornare anche le ${linkedPedane.length} pedane già prodotte in questa sessione con i nuovi dati?`,
              variant: 'DANGER',
              confirmText: 'Sì, Aggiorna Pedane',
              cancelText: 'No, Mantieni Vecchi Dati'
          });
      }

      let newSnapshotArticolo = undefined;
      let newSnapshotLotto = undefined;
      
      if (propagateToPedane) {
          const art = state.articoli.find(a => a.id === editSessionData.articoloId);
          const lot = state.sigleLotto.find(l => l.id === editSessionData.siglaLottoId);
          if (art) newSnapshotArticolo = { id: art.id, nome: art.nome, codice: art.codice };
          if (lot) newSnapshotLotto = { id: lot.id, code: lot.code };
      }

      setState(prev => ({
          ...prev,
          sessioni: prev.sessioni.map(s => s.id === editingSession.id ? {
              ...s,
              articoloId: editSessionData.articoloId,
              siglaLottoId: editSessionData.siglaLottoId,
              dataIngresso: editSessionData.dataIngresso,
              note: editSessionData.note
          } : s),
          pedane: propagateToPedane ? prev.pedane.map(p => p.sessioneId === editingSession.id ? {
              ...p,
              snapshotArticolo: newSnapshotArticolo || p.snapshotArticolo,
              snapshotLotto: newSnapshotLotto || p.snapshotLotto
          } : p) : prev.pedane
      }));

      setIsEditSessionMode(false);
      setEditingSession(null);
      await showAlert({ title: 'Sessione Aggiornata', message: 'I dati della sessione sono stati modificati correttamente.', variant: 'SUCCESS' });
  };


  // Change Lotto Handlers
  const handleOpenSwitchLotto = (session: SessioneLinea) => {
    setSessionToSwitchLotto(session);
    setSwitchLottoData({
        siglaLottoId: '',
        dataIngresso: session.dataIngresso
    });
  };

  const handleConfirmSwitchLotto = async () => {
    if (!sessionToSwitchLotto || !switchLottoData.siglaLottoId) return;

    const now = new Date().toISOString();
    const newSession: SessioneLinea = {
        id: crypto.randomUUID(),
        turnoId: activeTurnoId!,
        linea: sessionToSwitchLotto.linea,
        articoloId: sessionToSwitchLotto.articoloId,
        siglaLottoId: switchLottoData.siglaLottoId,
        dataIngresso: switchLottoData.dataIngresso,
        inizio: now,
        warningSovrapposizione: false,
        note: ''
    };

    setState(prev => ({
        ...prev,
        sessioni: [
            ...prev.sessioni.map(s => s.id === sessionToSwitchLotto.id ? { ...s, fine: now } : s), // Close old
            newSession // Add new
        ]
    }));

    setSessionToSwitchLotto(null);
    await showAlert({ title: 'Cambio Lotto Effettuato', message: 'La vecchia sessione è stata chiusa e la nuova è stata avviata.', variant: 'SUCCESS' });
  };


  const handleSavePedana = (pedanaData: Omit<Pedana, 'id' | 'timestamp' | 'snapshotArticolo' | 'snapshotLotto'>) => {
    const session = state.sessioni.find(s => s.id === pedanaData.sessioneId);
    const art = session ? state.articoli.find(a => a.id === session.articoloId) : null;
    const lot = session ? state.sigleLotto.find(l => l.id === session.siglaLottoId) : null;

    const newPedana: Pedana = {
      ...pedanaData,
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      snapshotArticolo: art ? { id: art.id, nome: art.nome, codice: art.codice } : undefined,
      snapshotLotto: lot ? { id: lot.id, code: lot.code } : undefined
    };
    setState(prev => ({ ...prev, pedane: [...prev.pedane, newPedana] }));
  };

  const handleSaveScarto = (scartoData: Omit<Scarto, 'id' | 'timestamp'>) => {
    const newScarto: Scarto = {
      ...scartoData,
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString()
    };
    setState(prev => ({ ...prev, scarti: [...prev.scarti, newScarto] }));
  };

  const handleCloseTurno = async () => {
    const confirmed = await showConfirm({
        title: 'Chiudi Turno',
        message: 'Sei sicuro di voler chiudere il turno? Non potrai più aggiungere dati a questo turno.',
        variant: 'DANGER',
        confirmText: 'Chiudi Turno'
    });

    if(!confirmed) return;

    setState(prev => ({
        ...prev,
        turni: prev.turni.map(t => t.id === activeTurnoId ? { ...t, fine: new Date().toISOString(), status: 'CHIUSO' } : t),
        sessioni: prev.sessioni.map(s => (s.turnoId === activeTurnoId && !s.fine) ? { ...s, fine: new Date().toISOString() } : s)
    }));
    setActiveTurnoId(null);
    setView('HOME');
  };

  const toggleConflictSelection = (id: string) => {
    setSelectedConflictsToClose(prev => 
        prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const renderSortableHeader = (label: string, key: string) => {
    const isActive = sortConfig?.key === key;
    return (
        <th 
            onClick={() => handleSort(key)} 
            className="px-6 py-3 text-left font-medium text-gray-500 cursor-pointer hover:bg-gray-100 select-none group transition-colors"
        >
            <div className="flex items-center gap-1">
                {label} 
                <span className={`transition-opacity duration-200 ${isActive ? 'opacity-100 text-agri-600' : 'opacity-0 group-hover:opacity-40'}`}>
                     {isActive && sortConfig?.direction === 'desc' ? <ArrowDown size={14} /> : <ArrowUp size={14} />}
                </span>
            </div>
        </th>
    );
  };

  // --- Views ---

  const renderHome = () => (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full text-center mb-10">
          <div className="flex justify-center mb-4">
            <div className="bg-agri-600 p-4 rounded-2xl shadow-lg">
                <Factory size={48} className="text-white" />
            </div>
          </div>
          <h1 className="text-3xl font-black text-gray-900 mb-2">AgriTrack Pro</h1>
          <p className="text-gray-500">Monitoraggio Produzione</p>
        </div>

        <div className="w-full max-w-sm space-y-4">
           {activeTurnoId ? (
             <button 
                onClick={() => setView('MONITOR')}
                className="w-full bg-agri-600 text-white font-bold py-4 rounded-xl shadow-lg hover:bg-agri-700 flex items-center justify-center gap-3"
             >
                <PlayCircle size={24} />
                Torna al Turno Attivo
             </button>
           ) : (
            <button 
                onClick={handleStartTurno}
                className="w-full bg-agri-600 text-white font-bold py-4 rounded-xl shadow-lg hover:bg-agri-700 flex items-center justify-center gap-3"
             >
                <PlayCircle size={24} />
                Avvia Nuovo Turno
             </button>
           )}

            <div className="grid grid-cols-2 gap-4 mt-4">
                <button 
                    onClick={() => setView('REPORT')}
                    className="bg-white border border-gray-200 text-gray-700 font-bold py-4 rounded-xl shadow-sm hover:border-agri-500 flex flex-col items-center gap-2"
                >
                    <History size={24} className="text-agri-600" />
                    Report
                </button>
                <button 
                    onClick={() => setView('SETTINGS')}
                    className="bg-white border border-gray-200 text-gray-700 font-bold py-4 rounded-xl shadow-sm hover:border-agri-500 flex flex-col items-center gap-2"
                >
                    <Settings size={24} className="text-gray-500" />
                    Anagrafiche
                </button>
            </div>
        </div>
    </div>
  );

  if (view === 'HOME') return renderHome();

  // Get selected session details for modal
  const selectedSession = state.sessioni.find(s => s.id === selectedSessionId);
  const selectedArticle = state.articoli.find(a => a.id === selectedSession?.articoloId);
  const selectedProduct = selectedArticle && selectedArticle.prodottoId ? state.prodotti.find(p => p.id === selectedArticle.prodottoId) : null;

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col md:flex-row">
      <aside className="bg-white md:w-64 border-r border-gray-200 flex-shrink-0 flex md:flex-col justify-between sticky top-0 z-20 shadow-sm">
        <div className="p-4 md:p-6 flex items-center gap-3 cursor-pointer" onClick={() => setView('HOME')}>
            <div className="bg-agri-600 p-2 rounded-lg">
                <Factory size={24} className="text-white" />
            </div>
            <span className="font-bold text-gray-800 text-lg hidden md:block">AgriTrack</span>
        </div>
        
        <nav className="flex md:flex-col flex-1 px-4 md:px-4 gap-2 overflow-x-auto md:overflow-visible">
            {activeTurnoId && (
                <button onClick={() => setView('MONITOR')} className={`flex items-center gap-3 px-4 py-3 rounded-lg font-medium transition-colors whitespace-nowrap ${view === 'MONITOR' ? 'bg-agri-50 text-agri-700' : 'text-gray-600 hover:bg-gray-50'}`}>
                    <LayoutDashboard size={20} /> Monitoraggio
                </button>
            )}
            <button onClick={() => setView('REPORT')} className={`flex items-center gap-3 px-4 py-3 rounded-lg font-medium transition-colors whitespace-nowrap ${view === 'REPORT' ? 'bg-agri-50 text-agri-700' : 'text-gray-600 hover:bg-gray-50'}`}>
                <FileText size={20} /> Report
            </button>
            <button onClick={() => setView('SETTINGS')} className={`flex items-center gap-3 px-4 py-3 rounded-lg font-medium transition-colors whitespace-nowrap ${view === 'SETTINGS' ? 'bg-agri-50 text-agri-700' : 'text-gray-600 hover:bg-gray-50'}`}>
                <Settings size={20} /> Anagrafiche
            </button>
        </nav>

        {activeTurno && (
             <div className="p-4 border-t border-gray-200">
                <button onClick={handleCloseTurno} className="w-full flex items-center gap-2 text-red-600 hover:bg-red-50 px-4 py-3 rounded-lg transition-colors text-sm font-bold">
                    <LogOut size={18} /> Chiudi Turno
                </button>
             </div>
        )}
      </aside>

      <main className="flex-1 p-4 md:p-8 overflow-y-auto">
        {view === 'MONITOR' && activeTurno ? (
            <div className="max-w-5xl mx-auto space-y-8">
                {/* Header Turno */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                        <span className="bg-agri-100 text-agri-800 text-xs font-bold px-2 py-1 rounded uppercase tracking-wider">
                            Turno Attivo
                        </span>
                        <h2 className="text-3xl font-black text-gray-900 mt-1">Produzione</h2>
                        <p className="text-gray-500 text-sm">Operatore: {activeTurno.operatore} • Inizio: {new Date(activeTurno.inizio).toLocaleTimeString().slice(0,5)}</p>
                    </div>
                    
                    <div className="flex gap-3 w-full md:w-auto">
                        <button onClick={() => setIsScartoModalOpen(true)} className="flex-1 md:flex-none bg-white border-2 border-red-100 hover:border-red-300 text-red-600 font-bold px-4 py-3 rounded-xl shadow-sm transition-all flex items-center justify-center gap-2">
                            <span className="bg-red-100 p-1 rounded-full"><Plus size={16} /></span> Scarto
                        </button>
                        <button onClick={() => setIsNewSessionMode(true)} className="flex-1 md:flex-none bg-gray-900 hover:bg-gray-800 text-white font-bold px-4 py-3 rounded-xl shadow-lg transition-all flex items-center justify-center gap-2">
                            <Plus size={20} /> Nuova Sessione
                        </button>
                    </div>
                </div>

                {/* ACTIVE SESSIONS */}
                {/* [Keep Existing New Session Form Here] */}
                {isNewSessionMode && (
                    <div className="bg-white p-6 rounded-xl shadow-lg border border-agri-100 animate-in slide-in-from-top-4">
                        <h3 className="font-bold text-lg mb-4 text-gray-800">Avvia Nuova Sessione</h3>
                        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                            <div>
                                <label className="block text-sm font-medium text-gray-500 mb-1">Linea</label>
                                <select className="w-full p-2 border border-gray-300 rounded-lg font-medium" value={newSessionData.linea} onChange={e => setNewSessionData({...newSessionData, linea: e.target.value as LineaName})}>
                                    {Object.values(LineaName).map(l => <option key={l} value={l}>{l}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-500 mb-1">Data Ingresso</label>
                                <input type="date" className="w-full p-2 border border-gray-300 rounded-lg font-medium" value={newSessionData.dataIngresso} onChange={e => setNewSessionData({...newSessionData, dataIngresso: e.target.value})} />
                            </div>
                            <div>
                                <SmartSelect 
                                    label="Sigla Lotto"
                                    options={lottoOptions}
                                    value={newSessionData.siglaLottoId}
                                    onSelect={(id) => setNewSessionData({...newSessionData, siglaLottoId: id, articoloId: ''})}
                                    placeholder="Codice Lotto..."
                                />
                            </div>
                            <div>
                                <SmartSelect 
                                    label="Articolo"
                                    options={filteredArticoli}
                                    value={newSessionData.articoloId}
                                    onSelect={(id) => setNewSessionData({...newSessionData, articoloId: id})}
                                    placeholder="Codice Articolo..."
                                    disabled={!newSessionData.siglaLottoId}
                                />
                            </div>
                        </div>
                        <div className="flex justify-end gap-3">
                            <button onClick={() => setIsNewSessionMode(false)} className="px-4 py-2 text-gray-500 font-medium">Annulla</button>
                            <button onClick={handleStartSession} className="px-6 py-2 bg-agri-600 text-white rounded-lg font-bold shadow hover:bg-agri-700">Avvia Sessione</button>
                        </div>
                    </div>
                )}

                {activeSessions.length === 0 ? (
                    <div className="text-center py-20 bg-white rounded-xl border border-dashed border-gray-300">
                        <p className="text-gray-400 font-medium">Nessuna sessione attiva.</p>
                        <p className="text-gray-400 text-sm">Clicca "Nuova Sessione" per iniziare.</p>
                    </div>
                ) : (
                    <div className="grid md:grid-cols-2 gap-6">
                        {activeSessions.map(session => {
                            const articolo = state.articoli.find(a => a.id === session.articoloId)!;
                            const lottoCode = state.sigleLotto.find(s => s.id === session.siglaLottoId)?.code || '???';
                            return (
                                <SessionCard 
                                    key={session.id}
                                    sessione={session}
                                    articolo={articolo}
                                    dataIngresso={session.dataIngresso}
                                    siglaLottoCode={lottoCode}
                                    pedaneSessione={state.pedane.filter(p => p.sessioneId === session.id)}
                                    onAddPedana={() => {
                                        setSelectedSessionId(session.id);
                                        setIsPedanaModalOpen(true);
                                    }}
                                    onCloseSession={() => handleCloseSession(session.id)}
                                    onChangeLotto={() => handleOpenSwitchLotto(session)}
                                    onEditSession={() => handleEditSession(session)}
                                />
                            );
                        })}
                    </div>
                )}

                {/* Session History Table */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                    <div className="px-6 py-4 border-b border-gray-200 bg-gray-50 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                             <Archive size={18} className="text-gray-500"/>
                             <h3 className="font-bold text-gray-700">Storico Sessioni Turno</h3>
                        </div>
                        <div className="flex items-center gap-3">
                            <span className="text-xs text-gray-400">{processedSessions.length} sessioni</span>
                            <div className="h-4 w-px bg-gray-300"></div>
                            {sortConfig && (
                                <button
                                    onClick={resetSort}
                                    className="p-1.5 rounded transition-colors text-orange-400 hover:bg-orange-50 hover:text-orange-600"
                                    title="Resetta Ordinamento"
                                >
                                    <RotateCcw size={18} />
                                </button>
                            )}
                            <button 
                                onClick={() => setShowFilters(!showFilters)}
                                className={`p-1.5 rounded transition-colors ${showFilters || hasActiveFilters ? 'bg-agri-100 text-agri-700' : 'text-gray-400 hover:bg-gray-100 hover:text-gray-600'}`}
                                title="Filtra tabella"
                            >
                                <Filter size={18} />
                            </button>
                        </div>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="min-w-full text-sm">
                            <thead>
                                <tr className="bg-gray-50 border-b border-gray-200">
                                    {renderSortableHeader('Inizio/Fine', 'inizio')}
                                    {renderSortableHeader('Linea', 'linea')}
                                    {renderSortableHeader('Articolo', 'articoloNome')}
                                    {renderSortableHeader('Lotto', 'lottoCodice')}
                                    {renderSortableHeader('Stato', 'stato')}
                                    {renderSortableHeader('Note', 'note')}
                                    <th className="px-6 py-3 text-right font-medium text-gray-500">Azioni</th>
                                </tr>
                                {/* Filter Row - Discreta e a scomparsa */}
                                {showFilters && (
                                    <tr className="bg-gray-50 border-b border-gray-100 animate-in fade-in slide-in-from-top-1">
                                        <th className="px-6 py-2 min-w-[200px]">
                                            <div className="flex flex-col gap-1">
                                                <select 
                                                    className="w-full text-xs p-1 rounded border-gray-200 bg-white focus:ring-1 focus:ring-agri-500 outline-none"
                                                    value={timeFilter.mode}
                                                    onChange={e => setTimeFilter({...timeFilter, mode: e.target.value as any})}
                                                >
                                                    <option value="AFTER">Dopo le...</option>
                                                    <option value="BEFORE">Prima delle...</option>
                                                    <option value="RANGE">Tra le... e le...</option>
                                                </select>
                                                <div className="flex gap-1">
                                                    <input 
                                                        type="time" 
                                                        className="w-full text-xs p-1 rounded border-gray-200 bg-white focus:ring-1 focus:ring-agri-500 outline-none"
                                                        value={timeFilter.start}
                                                        onChange={e => setTimeFilter({...timeFilter, start: e.target.value})}
                                                    />
                                                    {timeFilter.mode === 'RANGE' && (
                                                        <input 
                                                            type="time" 
                                                            className="w-full text-xs p-1 rounded border-gray-200 bg-white focus:ring-1 focus:ring-agri-500 outline-none"
                                                            value={timeFilter.end}
                                                            onChange={e => setTimeFilter({...timeFilter, end: e.target.value})}
                                                        />
                                                    )}
                                                </div>
                                            </div>
                                        </th>
                                        <th className="px-6 py-2 align-top">
                                            <select 
                                                className="w-full text-xs p-1.5 rounded border-gray-200 bg-white focus:ring-1 focus:ring-agri-500 focus:border-agri-500 outline-none"
                                                value={filters.linea}
                                                onChange={e => setFilters({...filters, linea: e.target.value})}
                                            >
                                                <option value="">Tutte</option>
                                                {Object.values(LineaName).map(l => <option key={l} value={l}>{l}</option>)}
                                            </select>
                                        </th>
                                        <th className="px-6 py-2 align-top">
                                            <input 
                                                type="text" 
                                                placeholder="Cerca..." 
                                                className="w-full text-xs p-1.5 rounded border-gray-200 bg-white focus:ring-1 focus:ring-agri-500 outline-none"
                                                value={filters.articolo}
                                                onChange={e => setFilters({...filters, articolo: e.target.value})}
                                            />
                                        </th>
                                        <th className="px-6 py-2 align-top">
                                             <input 
                                                type="text" 
                                                placeholder="Cerca..." 
                                                className="w-full text-xs p-1.5 rounded border-gray-200 bg-white focus:ring-1 focus:ring-agri-500 outline-none"
                                                value={filters.lotto}
                                                onChange={e => setFilters({...filters, lotto: e.target.value})}
                                            />
                                        </th>
                                        <th className="px-6 py-2 align-top">
                                            <select 
                                                className="w-full text-xs p-1.5 rounded border-gray-200 bg-white focus:ring-1 focus:ring-agri-500 focus:border-agri-500 outline-none"
                                                value={filters.stato}
                                                onChange={e => setFilters({...filters, stato: e.target.value})}
                                            >
                                                <option value="">Tutti</option>
                                                <option value="ATTIVA">Attiva</option>
                                                <option value="CHIUSA">Chiusa</option>
                                            </select>
                                        </th>
                                        <th className="px-6 py-2 align-top">
                                            <input 
                                                type="text" 
                                                placeholder="Cerca..." 
                                                className="w-full text-xs p-1.5 rounded border-gray-200 bg-white focus:ring-1 focus:ring-agri-500 outline-none"
                                                value={filters.note}
                                                onChange={e => setFilters({...filters, note: e.target.value})}
                                            />
                                        </th>
                                        <th className="px-6 py-2 text-right align-top">
                                            {hasActiveFilters && (
                                                <button 
                                                    onClick={clearFilters}
                                                    className="text-gray-400 hover:text-red-500 p-1"
                                                    title="Rimuovi filtri"
                                                >
                                                    <XCircle size={16} />
                                                </button>
                                            )}
                                        </th>
                                    </tr>
                                )}
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {processedSessions.length === 0 ? (
                                    <tr><td colSpan={7} className="px-6 py-8 text-center text-gray-400">Nessuna sessione trovata.</td></tr>
                                ) : (
                                    processedSessions.map(session => {
                                        const art = state.articoli.find(a => a.id === session.articoloId);
                                        const lot = state.sigleLotto.find(l => l.id === session.siglaLottoId);
                                        const isCurrentlyActive = activeSessions.some(activeS => 
                                            activeS.linea === session.linea && 
                                            activeS.articoloId === session.articoloId && 
                                            activeS.siglaLottoId === session.siglaLottoId
                                        );
                                        
                                        const isEditingStart = editingCell?.sessionId === session.id && editingCell?.field === 'inizio';
                                        const isEditingEnd = editingCell?.sessionId === session.id && editingCell?.field === 'fine';
                                        const isEditingNote = editingCell?.sessionId === session.id && editingCell?.field === 'note';

                                        return (
                                            <tr key={session.id} className="hover:bg-gray-50 transition-colors">
                                                <td className="px-6 py-3 text-gray-600 flex items-center gap-2">
                                                    {/* Inizio Inline Edit */}
                                                    {isEditingStart ? (
                                                        <input 
                                                            autoFocus
                                                            type="time" 
                                                            className="border border-agri-400 rounded px-1 py-0.5 text-xs bg-white w-20"
                                                            defaultValue={new Date(session.inizio).toLocaleTimeString('it-IT', {hour:'2-digit', minute:'2-digit'})}
                                                            onBlur={(e) => handleUpdateSessionTime(session.id, 'inizio', e.target.value)}
                                                            onKeyDown={(e) => {
                                                                if(e.key === 'Enter') handleUpdateSessionTime(session.id, 'inizio', e.currentTarget.value);
                                                                if(e.key === 'Escape') setEditingCell(null);
                                                            }}
                                                        />
                                                    ) : (
                                                        <span 
                                                            className="cursor-pointer hover:bg-gray-200 rounded px-1"
                                                            title={`Inizio: ${formatDateTime(session.inizio)} (Doppio click per modificare)`}
                                                            onDoubleClick={() => setEditingCell({ sessionId: session.id, field: 'inizio'})}
                                                        >
                                                            {formatTime(session.inizio)}
                                                        </span>
                                                    )}
                                                    
                                                    <span>-</span>
                                                    
                                                    {/* Fine Inline Edit */}
                                                    {session.fine ? (
                                                        isEditingEnd ? (
                                                            <input 
                                                                autoFocus
                                                                type="time" 
                                                                className="border border-agri-400 rounded px-1 py-0.5 text-xs bg-white w-20"
                                                                defaultValue={new Date(session.fine).toLocaleTimeString('it-IT', {hour:'2-digit', minute:'2-digit'})}
                                                                onBlur={(e) => handleUpdateSessionTime(session.id, 'fine', e.target.value)}
                                                                onKeyDown={(e) => {
                                                                    if(e.key === 'Enter') handleUpdateSessionTime(session.id, 'fine', e.currentTarget.value);
                                                                    if(e.key === 'Escape') setEditingCell(null);
                                                                }}
                                                            />
                                                        ) : (
                                                            <span 
                                                                className="cursor-pointer hover:bg-gray-200 rounded px-1"
                                                                title={`Fine: ${formatDateTime(session.fine)} (Doppio click per modificare)`}
                                                                onDoubleClick={() => setEditingCell({ sessionId: session.id, field: 'fine'})}
                                                            >
                                                                {formatTime(session.fine)}
                                                            </span>
                                                        )
                                                    ) : (
                                                        <span>...</span>
                                                    )}
                                                </td>
                                                <td className="px-6 py-3 font-medium text-gray-800">{session.linea}</td>
                                                <td className="px-6 py-3 text-gray-700">{art?.nome}</td>
                                                <td className="px-6 py-3 font-mono text-xs">{lot?.code}</td>
                                                <td className="px-6 py-3">
                                                    {session.fine ? (
                                                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-800">Chiusa</span>
                                                    ) : (
                                                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800 animate-pulse">Attiva</span>
                                                    )}
                                                </td>
                                                <td className="px-6 py-3 text-sm text-gray-500 max-w-[150px]">
                                                    {isEditingNote ? (
                                                        <input 
                                                            autoFocus
                                                            type="text" 
                                                            className="w-full border border-agri-400 rounded px-2 py-1 text-sm bg-white"
                                                            defaultValue={session.note || ''}
                                                            onBlur={(e) => handleUpdateSessionNote(session.id, e.target.value)}
                                                            onKeyDown={(e) => {
                                                                if(e.key === 'Enter') handleUpdateSessionNote(session.id, e.currentTarget.value);
                                                                if(e.key === 'Escape') setEditingCell(null);
                                                            }}
                                                        />
                                                    ) : (
                                                        <div 
                                                            className="truncate cursor-pointer hover:bg-gray-100 rounded px-1 py-0.5 min-h-[24px]"
                                                            title={session.note || "Doppio click per aggiungere nota"}
                                                            onDoubleClick={() => setEditingCell({ sessionId: session.id, field: 'note'})}
                                                        >
                                                            {session.note || <span className="text-gray-300">-</span>}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-6 py-3 text-right flex justify-end gap-2">
                                                    <button 
                                                        onClick={() => handleEditSession(session)}
                                                        className="text-gray-400 hover:text-orange-600 p-1"
                                                        title="Modifica"
                                                    >
                                                        <Pencil size={16} />
                                                    </button>
                                                    {session.fine && (
                                                        isCurrentlyActive ? (
                                                            <span className="inline-flex items-center gap-1 text-gray-400 bg-gray-100 px-3 py-1 rounded text-xs font-bold cursor-not-allowed opacity-70">
                                                                <Activity size={12}/> In Corso
                                                            </span>
                                                        ) : (
                                                            <button 
                                                                onClick={() => handleResumeSession(session)}
                                                                className="text-agri-600 hover:text-agri-800 hover:bg-agri-50 px-3 py-1 rounded text-xs font-bold transition-colors flex items-center gap-1"
                                                            >
                                                                <Play size={12}/> Riprendi
                                                            </button>
                                                        )
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        ) : view === 'REPORT' ? (
            <div className="max-w-6xl mx-auto">
                <div className="flex items-center gap-2 mb-8">
                     <button onClick={() => setView('HOME')} className="text-gray-400 hover:text-gray-600 font-bold text-sm">← HOME</button>
                     <h2 className="text-2xl font-black text-gray-900">Report Produzione</h2>
                </div>
                <ReportDashboard data={state} articolis={state.articoli} />
            </div>
        ) : view === 'SETTINGS' ? (
             <div className="max-w-6xl mx-auto">
                <div className="flex items-center gap-2 mb-8">
                     <button onClick={() => setView('HOME')} className="text-gray-400 hover:text-gray-600 font-bold text-sm">← HOME</button>
                     <h2 className="text-2xl font-black text-gray-900">Anagrafiche</h2>
                </div>
                <SettingsDashboard 
                  data={state} 
                  onUpdateData={(newData) => setState(prev => ({ ...prev, ...newData }))} 
                />
            </div>
        ) : null}

      </main>

      {/* MODALS */}
      
      {/* EDIT SESSION MODAL */}
      {isEditSessionMode && editingSession && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95">
                <div className="bg-orange-500 px-6 py-4 flex justify-between items-center text-white">
                    <h3 className="font-bold text-lg flex items-center gap-2">
                        <Pencil size={20} /> Modifica Sessione
                    </h3>
                    <button onClick={() => { setIsEditSessionMode(false); setEditingSession(null); }} className="hover:bg-orange-600 p-1 rounded">
                        <X size={20} />
                    </button>
                </div>
                <div className="p-6">
                    <div className="mb-4 bg-orange-50 p-3 rounded text-sm text-orange-900">
                        Stai modificando la sessione su <strong>{editingSession.linea}</strong> iniziata alle {formatTime(editingSession.inizio)}.
                    </div>
                    <div className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Data Ingresso</label>
                            <input 
                                type="date" 
                                className="w-full p-2 border border-gray-300 rounded-lg" 
                                value={editSessionData.dataIngresso} 
                                onChange={e => setEditSessionData({...editSessionData, dataIngresso: e.target.value})} 
                            />
                        </div>
                        <div>
                             <SmartSelect 
                                label="Lotto"
                                options={lottoOptions}
                                value={editSessionData.siglaLottoId}
                                onSelect={(id) => setEditSessionData({...editSessionData, siglaLottoId: id, articoloId: ''})}
                                placeholder="Codice Lotto..."
                            />
                        </div>
                        <div>
                             <SmartSelect 
                                label="Articolo"
                                options={filteredEditArticoli}
                                value={editSessionData.articoloId}
                                onSelect={(id) => setEditSessionData({...editSessionData, articoloId: id})}
                                placeholder="Codice Articolo..."
                                disabled={!editSessionData.siglaLottoId}
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Note / Annotazioni</label>
                            <textarea 
                                className="w-full p-2 border border-gray-300 rounded-lg text-sm" 
                                rows={3}
                                placeholder="Es. Guasto meccanico, cambio operatore..."
                                value={editSessionData.note} 
                                onChange={e => setEditSessionData({...editSessionData, note: e.target.value})} 
                            />
                        </div>
                    </div>
                    <div className="mt-6 flex gap-3">
                         <button onClick={() => { setIsEditSessionMode(false); setEditingSession(null); }} className="flex-1 px-4 py-2 border rounded-lg hover:bg-gray-50">Annulla</button>
                         <button 
                            onClick={handleSaveSessionChanges}
                            className="flex-1 px-4 py-2 bg-orange-600 text-white rounded-lg font-bold hover:bg-orange-700"
                         >
                            Salva Modifiche
                         </button>
                    </div>
                </div>
            </div>
          </div>
      )}

      {/* UNIFIED CONFLICT MODAL */}
      {pendingSession && conflictingSessions.length > 0 && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[100] p-4">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95">
                <div className="bg-orange-100 px-6 py-4 flex items-center gap-3 border-b border-orange-200">
                    <div className="bg-orange-200 p-2 rounded-full text-orange-700">
                        <AlertTriangle size={24} />
                    </div>
                    <div>
                        <h3 className="font-bold text-lg text-orange-900">Linea Occupata ({conflictingSessions.length})</h3>
                        <p className="text-orange-700 text-xs">Ci sono già sessioni attive su {pendingSession.linea}</p>
                    </div>
                </div>
                <div className="p-6">
                    <p className="text-gray-600 mb-4 text-sm">Seleziona le sessioni da chiudere prima di avviare la nuova:</p>

                    <div className="max-h-48 overflow-y-auto border border-gray-200 rounded-lg mb-6 divide-y divide-gray-100">
                        {conflictingSessions.map(conf => (
                            <div key={conf.id} className="p-3 hover:bg-gray-50 flex items-start gap-3">
                                <button onClick={() => toggleConflictSelection(conf.id)} className="mt-0.5">
                                    {selectedConflictsToClose.includes(conf.id) 
                                        ? <CheckSquare className="text-agri-600" size={20} /> 
                                        : <Square className="text-gray-400" size={20} />
                                    }
                                </button>
                                <div className="text-sm">
                                    <p className="font-bold text-gray-800">{state.articoli.find(a => a.id === conf.articoloId)?.nome}</p>
                                    <p className="text-gray-500 text-xs">
                                        Lotto: {state.sigleLotto.find(s => s.id === conf.siglaLottoId)?.code}
                                        <span className="mx-2">•</span> 
                                        Inizio: {formatTime(conf.inizio)}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="grid grid-cols-1 gap-3">
                        <button 
                            onClick={() => executeStartSession(pendingSession, selectedConflictsToClose)}
                            className="w-full bg-agri-600 hover:bg-agri-700 text-white font-bold py-3 rounded-lg flex items-center justify-center gap-2 shadow-sm transition-colors"
                        >
                            <RefreshCw size={18} /> 
                            {selectedConflictsToClose.length > 0 
                                ? `Chiudi Selezionate (${selectedConflictsToClose.length}) e Avvia`
                                : "Avvia Nuova (Mantieni tutte le precedenti)"
                            }
                        </button>
                        
                        {selectedConflictsToClose.length > 0 && (
                            <button 
                                onClick={() => executeStartSession(pendingSession, [])}
                                className="w-full bg-orange-100 hover:bg-orange-200 text-orange-800 font-bold py-3 rounded-lg flex items-center justify-center gap-2 border border-orange-200 transition-colors"
                            >
                                <AlertTriangle size={18} /> Avvia Comunque (Sovrapponi)
                            </button>
                        )}
                        
                        <button 
                             onClick={() => {
                                 setPendingSession(null);
                                 setConflictingSessions([]);
                             }}
                             className="w-full bg-white hover:bg-gray-50 text-gray-600 font-bold py-3 rounded-lg flex items-center justify-center gap-2 border border-gray-300 transition-colors"
                        >
                            Annulla Operazione
                        </button>
                    </div>
                </div>
            </div>
        </div>
      )}

      {/* Switch Lotto Modal */}
      {sessionToSwitchLotto && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95">
                <div className="bg-blue-600 px-6 py-4 flex justify-between items-center text-white">
                    <h3 className="font-bold text-lg flex items-center gap-2">
                        <RefreshCw size={20} /> Cambio Lotto Rapido
                    </h3>
                    <button onClick={() => setSessionToSwitchLotto(null)} className="hover:bg-blue-700 p-1 rounded">
                        <X size={20} />
                    </button>
                </div>
                <div className="p-6">
                    <div className="mb-4 bg-blue-50 p-3 rounded text-sm text-blue-800">
                        <p>Stai cambiando lotto per la linea <strong>{sessionToSwitchLotto.linea}</strong>.</p>
                        <p>Articolo: <strong>{state.articoli.find(a => a.id === sessionToSwitchLotto.articoloId)?.nome}</strong></p>
                        <p className="mt-1 text-xs text-blue-600 italic">Vengono mostrati solo i lotti compatibili con questo articolo.</p>
                    </div>

                    <div className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Nuova Data Ingresso</label>
                            <input 
                                type="date" 
                                className="w-full p-2 border border-gray-300 rounded-lg" 
                                value={switchLottoData.dataIngresso} 
                                onChange={e => setSwitchLottoData({...switchLottoData, dataIngresso: e.target.value})} 
                            />
                        </div>
                        <div>
                            <SmartSelect 
                                label="Nuovo Lotto"
                                options={switchLottoOptions}
                                value={switchLottoData.siglaLottoId}
                                onSelect={(id) => setSwitchLottoData({...switchLottoData, siglaLottoId: id})}
                                placeholder="Seleziona nuovo codice..."
                            />
                        </div>
                    </div>

                    <div className="mt-6 flex gap-3">
                         <button onClick={() => setSessionToSwitchLotto(null)} className="flex-1 px-4 py-2 border rounded-lg hover:bg-gray-50">Annulla</button>
                         <button 
                            onClick={handleConfirmSwitchLotto}
                            disabled={!switchLottoData.siglaLottoId}
                            className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 disabled:opacity-50"
                         >
                            Conferma Cambio
                         </button>
                    </div>
                </div>
            </div>
        </div>
      )}

      {isPedanaModalOpen && selectedSession && selectedArticle && (
        <PedanaModal 
            isOpen={isPedanaModalOpen}
            onClose={() => setIsPedanaModalOpen(false)}
            sessione={selectedSession}
            articolo={selectedArticle}
            imballiOptions={state.imballi}
            calibriOptions={selectedProduct?.calibri || []}
            pedaneTodayCount={state.pedane.length}
            onSave={handleSavePedana}
        />
      )}

      {isScartoModalOpen && activeTurnoId && (
        <ScartoModal 
            isOpen={isScartoModalOpen}
            onClose={() => setIsScartoModalOpen(false)}
            turnoId={activeTurnoId}
            sigleLotto={state.sigleLotto}
            onSave={handleSaveScarto}
        />
      )}
    </div>
  );
};

export default App;