import React, { useState } from 'react';
import { ArrowUpRight, Copy, ShieldCheck, AlertTriangle, LineChart, X } from 'lucide-react';
import { ChartWidget } from './ChartWidget';

interface SignalData {
    tokenSymbol: string;
    tokenName: string;
    tokenAddress: string; // [NEW] Required for Chart
    type: 'BUY' | 'SELL';

    // Trade Plan
    entryPrice?: string;
    targetPrice?: string;
    stopLoss?: string;

    // Pro Data
    strategyName?: string;
    riskScore?: number;
    riskLevel?: 'LOW' | 'MEDIUM' | 'HIGH';

    liquidity: string;
    volume24h?: string;

    walletType: string;
    confidence: number;
    rxReason?: string;

    txHash: string;
    imageUrl?: string;
}

export function SignalCard({ data }: { data: SignalData }) {
    const [showChart, setShowChart] = useState(false);

    // Ensure we have a token address for the chart, even if missing (fallback to known one or empty)
    const chartTokenAddress = data.tokenAddress || 'So11111111111111111111111111111111111111112';

    const isBuy = data.type === 'BUY';
    const isPro = (data.walletType === 'SMART' || data.walletType === 'WHALE') && data.confidence >= 75;

    // Determine confidence color
    const confidenceColor = data.confidence > 80 ? 'text-green-400' :
        data.confidence > 50 ? 'text-yellow-400' : 'text-red-400';

    // Risk Color
    const riskColor = data.riskLevel === 'LOW' ? 'text-green-400' :
        data.riskLevel === 'MEDIUM' ? 'text-yellow-400' : 'text-red-500';

    return (
        <div className={`
            relative bg-gray-800 border-2 rounded-xl p-4 shadow-lg transition-all
            ${isPro ? 'border-yellow-500/50 shadow-yellow-900/20' : 'border-gray-700 hover:shadow-green-900/20'}
            ${showChart ? 'col-span-1 md:col-span-2 row-span-2' : ''} 
        `}>
            {/* Pro Badge */}
            {isPro && (
                <div className="absolute -top-3 right-4 bg-yellow-500 text-black text-xs font-bold px-2 py-1 rounded shadow-md flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" /> PRO TRADER
                </div>
            )}

            {/* Header */}
            <div className="flex justify-between items-start mb-3">
                <div className="flex items-center gap-3">
                    {data.imageUrl ? (
                        <img src={data.imageUrl} alt={data.tokenSymbol} className="w-12 h-12 rounded-full bg-gray-700 object-cover" />
                    ) : (
                        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center font-bold text-lg">
                            {data.tokenSymbol.slice(0, 2)}
                        </div>
                    )}
                    <div>
                        <h3 className="font-bold text-xl text-white tracking-tight">{data.tokenSymbol}</h3>
                        <p className="text-gray-400 text-xs font-medium max-w-[120px] truncate">{data.tokenName}</p>
                    </div>
                </div>
                <div className={`px-2 py-1 rounded text-xs font-bold uppercase tracking-wider ${isBuy ? 'bg-green-900/60 text-green-300 border border-green-700' : 'bg-red-900/60 text-red-300 border border-red-700'}`}>
                    {data.type}
                </div>
            </div>

            {/* Strategy & Risk */}
            <div className="flex items-center justify-between bg-gray-900/40 rounded-lg p-2 mb-3 border border-gray-700/50">
                <div className="flex flex-col">
                    <span className="text-[10px] text-gray-500 uppercase tracking-widest">Strategy</span>
                    <span className="text-sm font-semibold text-blue-200">{data.strategyName || 'Algorithmic'}</span>
                </div>
                <div className="flex flex-col items-end">
                    <span className="text-[10px] text-gray-500 uppercase tracking-widest">Risk</span>
                    <div className="flex items-center gap-1">
                        {data.riskLevel === 'HIGH' && <AlertTriangle className="w-3 h-3 text-red-500" />}
                        <span className={`text-sm font-bold ${riskColor}`}>{data.riskLevel || 'N/A'}</span>
                    </div>
                </div>
            </div>

            {/* Trade Plan */}
            <div className="grid grid-cols-3 gap-1 mb-4 text-center">
                <div className="bg-gray-900 p-2 rounded border border-gray-800">
                    <p className="text-[10px] text-gray-500">ENTRY</p>
                    <p className="font-mono text-xs text-white truncate" title={data.entryPrice}>{data.entryPrice || 'MKT'}</p>
                </div>
                <div className="bg-gray-900 p-2 rounded border border-gray-800">
                    <p className="text-[10px] text-gray-500">TARGET</p>
                    <p className="font-mono text-xs text-green-300 truncate" title={data.targetPrice}>{data.targetPrice || '-'}</p>
                </div>
                <div className="bg-gray-900 p-2 rounded border border-gray-800">
                    <p className="text-[10px] text-gray-500">STOP</p>
                    <p className="font-mono text-xs text-red-400 truncate" title={data.stopLoss}>{data.stopLoss || '-'}</p>
                </div>
            </div>

            {/* Metrics */}
            <div className="grid grid-cols-2 gap-2 text-sm mb-4 border-t border-gray-700/50 pt-3">
                <div>
                    <p className="text-gray-500 text-xs">Liquidity</p>
                    <p className="font-mono text-gray-300 text-xs">{data.liquidity}</p>
                </div>
                <div className="text-right">
                    <p className="text-gray-500 text-xs">Wallet Quality</p>
                    <div className="flex items-center justify-end gap-1">
                        <span className="font-bold text-indigo-300">{data.walletType}</span>
                    </div>
                </div>
            </div>

            {/* Chart Widget Area */}
            {showChart && (
                <div className="mb-4 animate-in fade-in zoom-in duration-300">
                    <ChartWidget tokenAddress={chartTokenAddress} />
                </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-gray-700">
                {/* Chart Toggle Button */}
                <button
                    onClick={() => setShowChart(!showChart)}
                    className={`
                        flex items-center gap-1 text-xs px-2 py-1 rounded transition-colors
                        ${showChart ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}
                    `}
                >
                    {showChart ? <X className="w-3 h-3" /> : <LineChart className="w-3 h-3" />}
                    {showChart ? 'Close Chart' : 'View Chart'}
                </button>

                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1 text-xs bg-gray-900 px-2 py-1 rounded">
                        <span className="text-gray-400">AI Confidence:</span>
                        <span className={`font-bold ${confidenceColor}`}>{data.confidence}%</span>
                    </div>
                    <a
                        href={`https://solscan.io/tx/${data.txHash}`}
                        target="_blank"
                        className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 transition-colors"
                    >
                        Tx <ArrowUpRight className="w-3 h-3" />
                    </a>
                </div>
            </div>
        </div>
    );
}
