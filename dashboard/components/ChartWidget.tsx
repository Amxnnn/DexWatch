'use client';

import React from 'react';

interface ChartWidgetProps {
    tokenAddress: string;
}

export function ChartWidget({ tokenAddress }: ChartWidgetProps) {
    // DexScreener embed URL
    // Note: Using token address usually redirects to the top pair
    const chartUrl = `https://dexscreener.com/solana/${tokenAddress}?embed=1&theme=dark&trades=0&info=0`;

    return (
        <div className="w-full h-[400px] bg-gray-900 rounded-lg overflow-hidden border border-gray-700 relative">
            <iframe
                src={chartUrl}
                className="w-full h-full border-0"
                title="DexScreener Chart"
            />
            <div className="absolute bottom-2 right-2 text-[10px] text-gray-500 bg-gray-900/80 px-1 rounded">
                Data by DexScreener
            </div>
        </div>
    );
}
