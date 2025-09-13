import React, { useState, useEffect } from 'react';
import { useStateContext } from '../contexts/ContextProvider';
import { useNavigate } from 'react-router-dom';

const RecentTrnx = () => {
	const { currentColor } = useStateContext();
	const [recentTransactions, setRecentTransactions] = useState([]);
	const [loading, setLoading] = useState(true);
	const navigate = useNavigate();

	useEffect(() => {
		const fetchData = async () => {
			try {
				const apiUrl = 'https://paper-api.alpaca.markets/v2/account/activities';
				const apiKeyId = import.meta.env.VITE_ALPACA_API_KEY;
				const apiSecretKey = import.meta.env.VITE_ALPACA_API_SECRET;

				const options = {
					method: 'GET',
					headers: {
						accept: 'application/json',
						'APCA-API-KEY-ID': apiKeyId,
						'APCA-API-SECRET-KEY': apiSecretKey,
					},
				};

				const response = await fetch(apiUrl, options);
				if (!response.ok) {
					throw new Error('Failed to fetch recent transactions');
				}
				const data = await response.json();
				setRecentTransactions(data.slice(0, 5));
			} catch (error) {
				console.error('Error fetching recent transactions:', error);
			} finally {
				setLoading(false);
			}
		};

		fetchData();
	}, []);

    const handleAllOrdersClick = () => {
        navigate('/dashboard/orders');
    };

	return (
		<div className='glass-card elevated rounded-2xl p-6 border border-white/10 hover:border-cyan-400/30 transition-all duration-300'>
			<div className='flex justify-between items-center mb-6'>
				<h3 className='text-xl font-bold text-white'>Recent Transactions</h3>
				<button
					type='button'
					className='text-sm text-cyan-400 hover:text-cyan-300 font-medium px-3 py-1 rounded-lg hover:bg-cyan-500/10 transition-all duration-300'
					onClick={handleAllOrdersClick}
				>
					All Orders →
				</button>
			</div>
			{loading ? (
				<div className='flex items-center justify-center py-12'>
					<div className='flex space-x-2'>
						<div className='w-3 h-3 bg-cyan-400 rounded-full animate-bounce' />
						<div className='w-3 h-3 bg-cyan-400 rounded-full animate-bounce' style={{ animationDelay: '0.1s' }} />
						<div className='w-3 h-3 bg-cyan-400 rounded-full animate-bounce' style={{ animationDelay: '0.2s' }} />
					</div>
				</div>
			) : recentTransactions.length > 0 ? (
				<div className='space-y-4'>
					{recentTransactions.map(
						({ id, symbol, side, qty, pcColor, price }, index) => (
							<div key={id} className='flex items-center justify-between p-4 bg-white/5 rounded-xl border border-white/10 hover:bg-white/10 transition-all duration-300 animate-fade-in-up' style={{ animationDelay: `${index * 100}ms` }}>
								<div className='flex items-center gap-4'>
									<div className={`w-12 h-12 rounded-xl flex items-center justify-center font-bold text-white ${
										side === 'buy' 
											? 'bg-gradient-to-br from-green-500 to-emerald-500' 
											: 'bg-gradient-to-br from-red-500 to-rose-500'
									}`}>
										{symbol?.charAt(0) || 'T'}
									</div>
									<div>
										<p className='text-white font-semibold'>{symbol || 'Unknown'}</p>
										<p className='text-sm text-gray-400 capitalize'>{side} • {qty} shares</p>
									</div>
								</div>
								<div className='text-right'>
									<p className={`text-lg font-bold ${
										side === 'buy' ? 'text-green-400' : 'text-red-400'
									}`}>
										${price || '0.00'}
									</p>
									<p className='text-xs text-gray-400'>Total</p>
								</div>
							</div>
						)
					)}
				</div>
			) : (
				<div className='text-center py-12'>
					<div className='w-16 h-16 bg-gray-500/20 rounded-full flex items-center justify-center mx-auto mb-4'>
						<svg className='w-8 h-8 text-gray-400' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
							<path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2' />
						</svg>
					</div>
					<p className='text-gray-400 text-sm'>No recent transactions available</p>
				</div>
			)}
		</div>
	);
};

export default RecentTrnx;

