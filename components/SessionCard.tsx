import React from 'react';
import { Play, Square, PlusCircle, RefreshCw, Pencil } from 'lucide-react';
import { SessioneLinea, Articolo, Pedana } from '../types';
import { formatTime } from '../utils';

interface SessionCardProps {
  sessione: SessioneLinea;
  articolo: Articolo;
  siglaLottoCode: string;
  dataIngresso: string;
  pedaneSessione: Pedana[];
  onAddPedana: () => void;
  onCloseSession: () => void;
  onChangeLotto: () => void;
  onEditSession: () => void;
}

const SessionCard: React.FC<SessionCardProps> = ({ 
  sessione, articolo, siglaLottoCode, dataIngresso, pedaneSessione, onAddPedana, onCloseSession, onChangeLotto, onEditSession 
}) => {
  const totColli = pedaneSessione.reduce((acc, p) => acc + p.numeroColli, 0);
  const totKg = pedaneSessione.reduce((acc, p) => acc + p.pesoTotale, 0);

  return (
    <div className="bg-white rounded-xl shadow-md border-l-8 border-agri-500 overflow-hidden relative">
      <div className="p-5">
        <div className="flex justify-between items-start mb-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="bg-gray-100 text-gray-800 text-xs font-bold px-2 py-0.5 rounded uppercase tracking-wide">
                {sessione.linea}
              </span>
              <span className="text-gray-400 text-xs flex items-center gap-1">
                <Play size={10} className="text-agri-500" fill="currentColor" /> In corso: {formatTime(sessione.inizio)}
              </span>
            </div>
            <h3 className="text-xl font-bold text-gray-900 leading-tight">{articolo.nome}</h3>
            <p className="text-sm text-gray-500 mt-1">
              Lotto: <span className="font-mono text-gray-700 font-medium">{siglaLottoCode}</span> ({dataIngresso})
            </p>
          </div>
          
          <div className="flex gap-2">
             <button 
                onClick={onEditSession}
                className="text-gray-400 hover:text-orange-600 bg-gray-50 hover:bg-orange-50 p-2 rounded-lg transition-colors"
                title="Modifica Sessione"
            >
                <Pencil size={20} />
            </button>
            <button 
                onClick={onChangeLotto}
                className="text-gray-400 hover:text-blue-600 bg-gray-50 hover:bg-blue-50 p-2 rounded-lg transition-colors"
                title="Cambia Lotto (Chiudi e Riapri)"
            >
                <RefreshCw size={20} />
            </button>
            <button 
                onClick={onCloseSession}
                className="text-gray-400 hover:text-red-600 bg-gray-50 hover:bg-red-50 p-2 rounded-lg transition-colors"
                title="Chiudi Sessione"
            >
                <Square size={20} fill="currentColor" />
            </button>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-3 gap-3 mb-6 bg-gray-50 p-3 rounded-lg border border-gray-100">
          <div className="text-center">
            <p className="text-xs text-gray-500 uppercase font-semibold">Pedane</p>
            <p className="text-lg font-bold text-gray-800">{pedaneSessione.length}</p>
          </div>
          <div className="text-center border-l border-gray-200">
            <p className="text-xs text-gray-500 uppercase font-semibold">Colli</p>
            <p className="text-lg font-bold text-gray-800">{totColli}</p>
          </div>
          <div className="text-center border-l border-gray-200">
            <p className="text-xs text-gray-500 uppercase font-semibold">Kg Tot</p>
            <p className="text-lg font-bold text-agri-600">{totKg.toLocaleString('it-IT', { maximumFractionDigits: 0 })}</p>
          </div>
        </div>

        {/* Action Button */}
        <button 
          onClick={onAddPedana}
          className="w-full bg-agri-600 active:bg-agri-800 hover:bg-agri-700 text-white py-3 rounded-xl font-bold shadow-md hover:shadow-lg transform transition-all active:scale-95 flex items-center justify-center gap-2"
        >
          <PlusCircle size={22} />
          NUOVA PEDANA
        </button>

        {/* Mini History */}
        {pedaneSessione.length > 0 && (
          <div className="mt-4 pt-4 border-t border-gray-100">
            <p className="text-xs text-gray-400 mb-2 uppercase tracking-wider font-semibold">Ultime registrazioni</p>
            <div className="space-y-2">
              {pedaneSessione.slice(-2).reverse().map(p => (
                <div key={p.id} className="flex justify-between items-center text-sm text-gray-600 bg-white p-1 rounded">
                  <span className="font-mono text-xs bg-gray-100 px-1 rounded">{p.stickerCode}</span>
                  <span>{p.numeroColli} colli</span>
                  <span className="font-bold">{p.pesoTotale.toFixed(0)} kg</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SessionCard;