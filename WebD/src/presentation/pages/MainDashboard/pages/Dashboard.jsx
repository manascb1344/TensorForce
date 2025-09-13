import React, { useState, useEffect, useMemo } from 'react';
import QuickTrade from '../components/QuickTrade';
import MarketSentiment from '../components/MarketSentiment';
import RecentTrnx from '../components/RecentTrnx';
import AreaChart from '../components/Charts/AreaChart';
import { useStateContext } from '../contexts/ContextProvider';
import { MdOutlineSupervisorAccount } from 'react-icons/md';
import { BsBoxSeam } from 'react-icons/bs';
import { FiBarChart } from 'react-icons/fi';
import { HiOutlineRefresh } from 'react-icons/hi';

const Dashboard = () => {
	const { currentColor } = useStateContext();

	const [apiData, setApiData] = useState(null);
	const [averageSentiment, setAverageSentiment] = useState(0);
	const [marketStatus, setMarketStatus] = useState(null);

	useEffect(() => {
		const fetchAccountData = async () => {
			try {
				const response = await fetch(
					'https://paper-api.alpaca.markets/v2/account',
					{
						method: 'GET',
						headers: {
							accept: 'application/json',
							'APCA-API-KEY-ID': import.meta.env.VITE_ALPACA_API_KEY,
							'APCA-API-SECRET-KEY': import.meta.env.VITE_ALPACA_API_SECRET,
						},
					}
				);

				if (!response.ok) {
					throw new Error('Failed to fetch account data');
				}

				const accountData = await response.json();
				setApiData(accountData);
			} catch (error) {
				console.error(error);
			}
		};

		fetchAccountData();
	}, []);

	useEffect(() => {
		const fetchMarketStatus = async () => {
			try {
				const response = await fetch(
					'https://paper-api.alpaca.markets/v2/clock',
					{
						method: 'GET',
						headers: {
							accept: 'application/json',
							'APCA-API-KEY-ID': import.meta.env.VITE_ALPACA_API_KEY,
							'APCA-API-SECRET-KEY': import.meta.env.VITE_ALPACA_API_SECRET,
						},
					}
				);
				const data = await response.json();
				setMarketStatus(data.is_open ? 'Open' : 'Closed');
			} catch (error) {
				console.error('Error fetching market status:', error);
			}
		};

		fetchMarketStatus();
	}, []);

	useEffect(() => {
		const fetchSentimentData = async () => {
			const myHeaders = new Headers();
			myHeaders.append('Content-Type', 'application/json');

			const raw = JSON.stringify({
				symbol: 'SPY',
			});

			const requestOptions = {
				method: 'POST',
				headers: myHeaders,
				body: raw,
				redirect: 'follow',
			};

			try {
				const response = await fetch(
					'http://localhost:5050/get_sentiment',
					requestOptions
				);
				const result = await response.text();
				setAverageSentiment(parseFloat(result));
			} catch (error) {
				console.error('Error fetching sentiment:', error);
			}
		};

		fetchSentimentData();
	}, []);

	const earningData = useMemo(
		() => [
			{
				icon: <MdOutlineSupervisorAccount />,
				amount: apiData ? apiData.account_number : '',
				title: 'Account Number',
				iconColor: '#03C9D7',
				iconBg: '#E5FAFB',
				pcColor: 'gray-200',
			},
			{
				icon: <BsBoxSeam />,
				amount: apiData ? `$${apiData.buying_power}` : '',
				title: 'Buying Power',
				iconColor: 'rgb(255, 244, 229)',
				iconBg: 'rgb(254, 201, 15)',
				pcColor: 'gray-200',
			},
			{
				icon: <FiBarChart />,
				amount: apiData ? `$${apiData.cash}` : '',
				title: 'Cash',
				iconColor: 'rgb(228, 106, 118)',
				iconBg: 'rgb(255, 244, 229)',
				pcColor: 'gray-200',
			},
			{
				icon: <HiOutlineRefresh />,
				amount: apiData
					? apiData.equity - apiData.last_equity !== 0
						? (apiData.equity - apiData.last_equity > 0 ? '+$' : '-$') +
							Math.abs(apiData.equity - apiData.last_equity).toFixed(2)
						: '$0.00'
					: '',
				title: 'Daily Change',
				iconColor: 'rgb(0, 194, 146)',
				iconBg: 'rgb(235, 250, 242)',
				pcColor:
					apiData && apiData.equity - apiData.last_equity >= 0
						? 'green-600'
						: 'red-600',
				percentage: apiData
					? `${(
							((apiData.equity - apiData.last_equity) / apiData.last_equity) *
							100
						).toFixed(2)}%`
					: '',
			},
		],
		[apiData]
	);

	return (
		<div className='mt-8 mb-24 px-4 md:px-6'>
			{/* Market Status Banner */}
			{marketStatus && (
				<div className='flex justify-center mb-8'>
					<div className='glass-card elevated rounded-2xl px-6 py-4 border border-white/10'>
						<div className='flex items-center gap-3'>
							<div className={`w-3 h-3 rounded-full ${marketStatus === 'Open' ? 'bg-green-400 animate-pulse' : 'bg-red-400'}`} />
							<p className='text-white text-lg font-medium'>
								Market is <span className={`font-bold ${marketStatus === 'Open' ? 'text-green-400' : 'text-red-400'}`}>{marketStatus}</span>
							</p>
						</div>
					</div>
				</div>
			)}

			{/* Account Overview Cards */}
			<div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8'>
				{earningData.map((item, index) => (
					<div
						key={item.title}
						className='group glass-card elevated rounded-2xl p-6 border border-white/10 hover:border-cyan-400/30 transition-all duration-300 hover:scale-105 hover:shadow-2xl hover:shadow-cyan-500/10 animate-fade-in-up'
						style={{ animationDelay: `${index * 100}ms` }}
					>
						<div className='flex items-center justify-between mb-4'>
							<button
								type='button'
								style={{
									color: item.iconColor,
									backgroundColor: item.iconBg,
								}}
								className='text-2xl rounded-xl p-3 hover:scale-110 transition-transform duration-300 shadow-lg'
							>
								{item.icon}
							</button>
							{item.percentage && (
								<span className={`text-sm font-semibold px-2 py-1 rounded-full ${
									item.pcColor === 'green-600' 
										? 'bg-green-500/20 text-green-400 border border-green-400/30' 
										: 'bg-red-500/20 text-red-400 border border-red-400/30'
								}`}>
									{item.percentage}
								</span>
							)}
						</div>
						<div>
							<p className='text-2xl font-bold text-white mb-1 group-hover:text-cyan-300 transition-colors duration-300'>
								{item.amount || '---'}
							</p>
							<p className='text-sm text-gray-400 font-medium'>{item.title}</p>
						</div>
						<div className='mt-4 h-1 bg-gradient-to-r from-cyan-400/20 to-blue-500/20 rounded-full overflow-hidden'>
							<div className='h-full bg-gradient-to-r from-cyan-400 to-blue-500 rounded-full animate-pulse' />
						</div>
					</div>
				))}
			</div>

			{/* Main Content Grid */}
			<div className='grid grid-cols-1 xl:grid-cols-3 gap-6 mb-8'>
				{/* Chart Section */}
				<div className='xl:col-span-2 glass-card elevated rounded-2xl p-6 border border-white/10 hover:border-cyan-400/30 transition-all duration-300'>
					<div className='flex items-center justify-between mb-6'>
						<h3 className='text-xl font-bold text-white'>Portfolio Performance</h3>
						<div className='flex gap-2'>
							<button className='px-3 py-1 text-xs font-medium text-cyan-400 bg-cyan-500/20 border border-cyan-400/30 rounded-lg hover:bg-cyan-500/30 transition-colors duration-300'>
								1D
							</button>
							<button className='px-3 py-1 text-xs font-medium text-gray-400 bg-white/5 border border-white/10 rounded-lg hover:bg-white/10 transition-colors duration-300'>
								1W
							</button>
							<button className='px-3 py-1 text-xs font-medium text-gray-400 bg-white/5 border border-white/10 rounded-lg hover:bg-white/10 transition-colors duration-300'>
								1M
							</button>
							<button className='px-3 py-1 text-xs font-medium text-gray-400 bg-white/5 border border-white/10 rounded-lg hover:bg-white/10 transition-colors duration-300'>
								1Y
							</button>
						</div>
					</div>
					<div className='h-80 flex items-center justify-center'>
						<AreaChart />
					</div>
				</div>

				{/* Quick Trade Section */}
				<div className='glass-card elevated rounded-2xl p-6 border border-white/10 hover:border-cyan-400/30 transition-all duration-300'>
					<div className='flex items-center justify-between mb-6'>
						<h3 className='text-xl font-bold text-white'>Quick Trade</h3>
						<div className='w-2 h-2 bg-green-400 rounded-full animate-pulse' />
					</div>
					<QuickTrade />
				</div>
			</div>

			{/* Bottom Widgets */}
			<div className='grid grid-cols-1 lg:grid-cols-2 gap-6'>
				<RecentTrnx />
				<MarketSentiment averageSentiment={0.76} />
			</div>
		</div>
	);
};

export default Dashboard;
