import React, { useMemo } from 'react';

// Lightweight Gauge Chart Component
const GaugeChart = ({ percent = 0, nrOfLevels = 20, id = 'gauge' }) => {
	const normalizedPercent = Math.min(Math.max(percent, 0), 1);
	const angle = normalizedPercent * 180; // Convert to degrees (0-180)

	const getColor = percent => {
		if (percent < 0.4) return '#ef4444'; // Red for negative
		if (percent < 0.6) return '#f59e0b'; // Yellow for neutral
		return '#10b981'; // Green for positive
	};

	return (
		<div className='relative w-full h-32 flex items-center justify-center'>
			<svg className='w-48 h-24' viewBox='0 0 200 100'>
				{/* Background arc */}
				<path
					d='M 20 80 A 60 60 0 0 1 180 80'
					fill='none'
					stroke='#e5e7eb'
					strokeWidth='8'
					className='dark:stroke-gray-600'
				/>

				{/* Foreground arc */}
				<path
					d='M 20 80 A 60 60 0 0 1 180 80'
					fill='none'
					stroke={getColor(normalizedPercent)}
					strokeWidth='8'
					strokeDasharray={`${(angle / 180) * 188} 188`}
					strokeLinecap='round'
					transform='rotate(180 100 80)'
				/>

				{/* Center circle */}
				<circle cx='100' cy='80' r='4' fill={getColor(normalizedPercent)} />

				{/* Percentage text */}
				<text
					x='100'
					y='70'
					textAnchor='middle'
					className='text-lg font-semibold fill-gray-900 dark:fill-gray-100'
				>
					{Math.round(normalizedPercent * 100)}%
				</text>
			</svg>
		</div>
	);
};

const MarketSentiment = ({ averageSentiment }) => {
	const sentimentLabel = useMemo(() => {
		if (averageSentiment >= 0 && averageSentiment < 0.25) {
			return 'Negative';
		} else if (averageSentiment >= 0.25 && averageSentiment < 0.4) {
			return 'Slightly Negative';
		} else if (averageSentiment >= 0.4 && averageSentiment < 0.6) {
			return 'Neutral';
		} else if (averageSentiment >= 0.6 && averageSentiment < 0.75) {
			return 'Slightly Positive';
		} else if (averageSentiment >= 0.75 && averageSentiment <= 1) {
			return 'Positive';
		}
	}, [averageSentiment]);

	return (
		<div className='glass-card elevated rounded-2xl p-6 border border-white/10 hover:border-cyan-400/30 transition-all duration-300'>
			<div className='flex items-center justify-between mb-6'>
				<h3 className='text-xl font-bold text-white'>Market Sentiment</h3>
				<div className='flex items-center gap-2'>
					<div className='w-2 h-2 bg-green-400 rounded-full animate-pulse' />
					<span className='text-xs text-gray-400'>Live</span>
				</div>
			</div>
			
			{averageSentiment > 0 && (
				<div className='text-center mb-6'>
					<div className='inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-cyan-500/20 to-blue-500/20 border border-cyan-400/30'>
						<div className={`w-2 h-2 rounded-full ${
							sentimentLabel === 'Positive' ? 'bg-green-400' :
							sentimentLabel === 'Slightly Positive' ? 'bg-blue-400' :
							sentimentLabel === 'Neutral' ? 'bg-yellow-400' :
							sentimentLabel === 'Slightly Negative' ? 'bg-orange-400' : 'bg-red-400'
						}`} />
						<p className='text-lg font-semibold text-white'>{sentimentLabel}</p>
					</div>
				</div>
			)}
			
			<div className='flex justify-center'>
				<GaugeChart
					id='gauge-chart2'
					nrOfLevels={20}
					percent={averageSentiment}
				/>
			</div>
			
			{/* Additional sentiment indicators */}
			<div className='mt-6 grid grid-cols-3 gap-4'>
				<div className='text-center'>
					<p className='text-2xl font-bold text-green-400'>+12%</p>
					<p className='text-xs text-gray-400'>Bullish</p>
				</div>
				<div className='text-center'>
					<p className='text-2xl font-bold text-yellow-400'>45%</p>
					<p className='text-xs text-gray-400'>Neutral</p>
				</div>
				<div className='text-center'>
					<p className='text-2xl font-bold text-red-400'>-8%</p>
					<p className='text-xs text-gray-400'>Bearish</p>
				</div>
			</div>
		</div>
	);
};

export default MarketSentiment;
