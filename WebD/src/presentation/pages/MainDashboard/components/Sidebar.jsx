import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { MdOutlineCancel } from 'react-icons/md';
import Tippy from '@tippyjs/react';
import { links } from '../data/dummy';
import { useAppContext } from '../../../providers/AppContextProvider';
import { useTheme } from '../../../hooks/useTheme';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';

const Sidebar = () => {
	const { activeMenu, setActiveMenu, screenSize } = useAppContext();
	const { theme } = useTheme();

	const handleCloseSidebar = () => {
		if (activeMenu && screenSize <= 900) {
			setActiveMenu(false);
		}
	};

	const activeLink =
		'flex items-center gap-4 pl-6 pr-4 py-4 rounded-xl text-white text-sm font-medium m-2 bg-gradient-to-r from-cyan-500/20 to-blue-600/20 border border-cyan-400/30 shadow-lg shadow-cyan-500/10 transition-all duration-300 hover:scale-105';
	const normalLink =
		'flex items-center gap-4 pl-6 pr-4 py-4 rounded-xl text-sm font-medium text-gray-300 hover:text-white hover:bg-white/5 m-2 transition-all duration-300 hover:scale-105 group';

	return (
        <Card className='ml-3 h-screen md:overflow-hidden overflow-auto md:hover:overflow-auto pb-10 glass-card elevated rounded-2xl border border-white/10 backdrop-blur-xl'>
			{activeMenu && (
				<>
					<CardContent className='p-6 border-b border-white/10'>
						<div className='flex justify-between items-center'>
							<Link
								to='/dashboard'
								onClick={handleCloseSidebar}
								className='items-center gap-3 flex text-xl font-bold tracking-tight text-white hover:scale-105 transition-transform duration-300'
							>
								<div className='relative'>
									<img
										src='/logo2.png'
										alt='TensorForce Logo'
										width='40'
										height='40'
										className='rounded-lg'
									/>
									<div className='absolute inset-0 bg-gradient-to-br from-cyan-400/20 to-blue-500/20 rounded-lg blur-sm -z-10' />
								</div>
								<span className='bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent'>
									TensorForce
								</span>
							</Link>
							<Tippy content='Close Menu' placement='bottom'>
								<Button
									variant="ghost"
									size="sm"
									onClick={() => setActiveMenu(prevActiveMenu => !prevActiveMenu)}
									className='text-xl rounded-full p-2 hover:bg-white/10 mt-4 block md:hidden transition-colors duration-300'
								>
									<MdOutlineCancel />
								</Button>
							</Tippy>
						</div>
					</CardContent>
					<CardContent className='mt-8 px-2'>
						{links.map(item => (
							<div key={item.title} className='mb-8'>
								<p className='text-cyan-400/80 text-xs font-semibold uppercase tracking-wider mb-4 px-4'>
									{item.title}
								</p>
								{item.links.map(link => (
                                <NavLink
                                    to={`/dashboard/${link.name}`}
										key={link.name}
										onClick={handleCloseSidebar}
										className={({ isActive }) =>
											isActive ? activeLink : normalLink
										}
									>
										<span className='text-lg group-hover:scale-110 transition-transform duration-300'>
											{link.icon}
										</span>
										<span className='capitalize group-hover:text-cyan-300 transition-colors duration-300'>
											{link.name}
										</span>
										{({ isActive }) => isActive && (
											<div className='ml-auto w-2 h-2 bg-cyan-400 rounded-full animate-pulse' />
										)}
									</NavLink>
								))}
							</div>
						))}
					</CardContent>
					
					{/* Bottom section with user info */}
					<div className='absolute bottom-6 left-6 right-6'>
						<Card className='glass-card elevated rounded-xl p-4 border border-white/10'>
							<CardContent className="p-0">
								<div className='flex items-center gap-3'>
									<div className='w-10 h-10 bg-gradient-to-br from-cyan-400 to-blue-500 rounded-full flex items-center justify-center'>
										<span className='text-white font-bold text-sm'>TF</span>
									</div>
									<div>
										<p className='text-white text-sm font-medium'>Trading Platform</p>
										<p className='text-gray-400 text-xs'>v2.0.1</p>
									</div>
								</div>
							</CardContent>
						</Card>
					</div>
				</>
			)}
		</Card>
	);
};

export default Sidebar;
