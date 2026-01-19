'use client';

import { useEffect, useState } from 'react';
import { socket } from '@/lib/socket';
import { SignalCard } from '@/components/SignalCard';
import { Activity, Radio } from 'lucide-react';

export default function Home() {
  const [signals, setSignals] = useState<any[]>([]);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    function onConnect() {
      setIsConnected(true);
    }

    function onDisconnect() {
      setIsConnected(false);
    }

    function onSignal(event: any) {
      // Add new signal to top of list
      setSignals((prev) => [event.data, ...prev].slice(0, 50));
    }

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('signal', onSignal);

    // Initial check
    if (socket.connected) {
      onConnect();
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('signal', onSignal);
    };
  }, []);

  return (
    <main className="min-h-screen bg-gray-950 text-gray-100 p-6">
      {/* Header */}
      <header className="flex justify-between items-center mb-8 border-b border-gray-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="bg-blue-600 p-2 rounded-lg">
            <Activity className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Solana Sniper Dashboard</h1>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 px-3 py-1 bg-gray-900 rounded-full border border-gray-800">
            <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
            <span className="text-xs font-mono text-gray-400">{isConnected ? 'LIVE' : 'DISCONNECTED'}</span>
          </div>
        </div>
      </header>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {signals.map((signal, idx) => (
          <SignalCard key={`${signal.txHash}-${idx}`} data={signal} />
        ))}
      </div>

      {signals.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 opacity-50">
          <Radio className="w-16 h-16 mb-4 text-gray-600 animate-pulse" />
          <h2 className="text-xl font-semibold text-gray-500">Waiting for signals...</h2>
          <p className="text-sm text-gray-600">Listening to Solana blockchain via Telegram Bot</p>
        </div>
      )}
    </main>
  );
}
