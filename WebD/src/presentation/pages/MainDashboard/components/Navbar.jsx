import React, { useEffect, useCallback } from 'react';
import { AiOutlineMenu } from 'react-icons/ai';
import { FiShoppingCart } from 'react-icons/fi';
import { MdKeyboardArrowDown } from 'react-icons/md';
import Tippy from '@tippyjs/react';
import { useAuth } from '../../../hooks/useAuth';
import { useAppContext } from '../../../providers/AppContextProvider';
import { useTheme } from '../../../hooks/useTheme';
import svg from '../../../../assets/avatar-svgrepo-com.svg';
import { Cart, UserProfile } from '.';

const NavButton = ({ title, customFunc, icon, color, dotColor }) => {
	const handleClick = () => {
		if (customFunc) {
			customFunc();
		}
	};
	return (
		<Tippy content={title} placement='bottom'>
			<button
				type='button'
				onClick={handleClick}
				style={{ color }}
				className='relative text-xl rounded-full p-3 hover:bg-light-gray'
			>
				<span
					style={{ background: dotColor }}
					className='absolute inline-flex rounded-full h-2 w-2 right-2 top-2'
				/>
				{icon}
			</button>
		</Tippy>
	);
};

const Navbar = () => {
	const {
		activeMenu,
		setActiveMenu,
		isClicked,
		setIsClicked,
		screenSize,
		setScreenSize,
	} = useAppContext();

    const { user, rawUser, isLoading } = useAuth();
	const { theme } = useTheme();

	const handleResize = useCallback(() => {
		setScreenSize(window.innerWidth);
	}, [setScreenSize]);

	useEffect(() => {
		const handleResizeCallback = () => {
			handleResize();
		};

		window.addEventListener('resize', handleResizeCallback);

		return () => window.removeEventListener('resize', handleResizeCallback);
	}, [handleResize]);

	useEffect(() => {
		setActiveMenu(screenSize > 900);
	}, [screenSize, setActiveMenu]);

	if (isLoading) {
		return <div>Loading</div>;
	}

    return (
        <div className='flex justify-between items-center p-4 md:mx-6 relative sticky top-0 z-10 backdrop-blur-md supports-[backdrop-filter]:bg-black/30 bg-black/20 rounded-2xl border border-white/10 shadow-2xl'>
			<NavButton
				title='Menu'
				customFunc={() => setActiveMenu(prevActiveMenu => !prevActiveMenu)}
				color={theme.color}
				icon={<AiOutlineMenu />}
			/>
			<div className='flex items-center gap-4'>
				{/* Market Status Indicator */}
				<div className='hidden md:flex items-center gap-2 px-3 py-2 bg-green-500/20 border border-green-400/30 rounded-lg'>
					<div className='w-2 h-2 bg-green-400 rounded-full animate-pulse' />
					<span className='text-green-300 text-sm font-medium'>Market Open</span>
				</div>
				
				{/* User Profile */}
				<Tippy content='Profile' placement='bottom'>
					<div
						className='flex items-center gap-3 cursor-pointer p-2 hover:bg-white/10 rounded-xl transition-all duration-300 group'
						onClick={() =>
							setIsClicked(prevState => ({
								...prevState,
								userProfile: !prevState.userProfile,
							}))
						}
					>
                        <div className='relative'>
                            <img
                                className='rounded-full w-10 h-10 border-2 border-cyan-400/30 group-hover:border-cyan-300/60 transition-colors duration-300'
                                src={(user?.picture || rawUser?.picture) || svg}
                                referrerPolicy='no-referrer'
                                alt='User Avatar'
                            />
                            <div className='absolute -bottom-1 -right-1 w-4 h-4 bg-green-500 rounded-full border-2 border-black' />
                        </div>
						<div className='hidden md:block'>
							<p className='text-white text-sm font-medium group-hover:text-cyan-300 transition-colors duration-300'>
								Hi, {user?.name || rawUser?.name || 'User'}
							</p>
							<p className='text-gray-400 text-xs'>
								{user?.email || rawUser?.email || 'user@example.com'}
							</p>
						</div>
						<MdKeyboardArrowDown className='text-gray-400 text-lg group-hover:text-cyan-300 transition-colors duration-300' />
					</div>
				</Tippy>
				{isClicked.userProfile && <UserProfile />}
			</div>
		</div>
	);
};

export default Navbar;
