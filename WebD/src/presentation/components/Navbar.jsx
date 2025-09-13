import React, { useState, useEffect } from 'react';
import { close, logo, menu } from '../../assets/index.js';
import Button from './Button';
import { useAuth0 } from '@auth0/auth0-react';
import { useNavigate } from 'react-router-dom';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { NavigationMenu, NavigationMenuContent, NavigationMenuItem, NavigationMenuLink, NavigationMenuList, NavigationMenuTrigger } from '@/components/ui/navigation-menu';

const Navbar = () => {
	const { isAuthenticated, loginWithRedirect, logout, user, isLoading } =
		useAuth0();
	const [toggle, setToggle] = useState(false);
	// console.log(user);

	const navigate = useNavigate();

    const handleDashboardClick = () => {
        navigate('/dashboard');
    };

	const handleLogin = () => {
		loginWithRedirect();
	};

	const handleLogout = () => {
		logout({ returnTo: window.location.origin });
	};

	const renderProfileButton = () => {
		if (isLoading) {
			return null;
		}

        if (isAuthenticated) {
            return (
                <div className='ml-auto'>
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<img
								className='w-10 h-10 rounded-full cursor-pointer'
								src={user.picture}
								referrerPolicy='no-referrer'
								alt='User dropdown'
							/>
						</DropdownMenuTrigger>
						<DropdownMenuContent className="w-56 glass-card elevated" align="end">
							<div className='px-4 py-3 text-sm text-gray-900 dark:text-white'>
								<div className='font-medium truncate'>{user.email}</div>
							</div>
							<DropdownMenuSeparator />
							<DropdownMenuItem onClick={handleDashboardClick}>
								Dashboard
							</DropdownMenuItem>
							<DropdownMenuItem>
								Settings
							</DropdownMenuItem>
							<DropdownMenuItem>
								Earnings
							</DropdownMenuItem>
							<DropdownMenuSeparator />
							<DropdownMenuItem onClick={handleLogout}>
								Sign out
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
				</div>
			);
		} else {
            return <Button onClick={handleLogin} label='Login' className='ml-auto' variant='ghost' />;
		}
	};

	return (
        <nav className='w-full flex py-4 items-center navbar sticky top-0 z-10 backdrop-blur-md supports-[backdrop-filter]:bg-black/40 bg-black/20 border-b border-white/10'>
			<img
				src={logo}
				alt='TensorForce'
                className='w-[124px] h-[32px] cursor-pointer hover:scale-105 transition-transform duration-300'
				onClick={() => navigate('/')}
			/>

			<ul className='list-none sm:flex hidden items-center flex-1 ml-6'>
                <li className='font-poppins font-normal cursor-pointer text-[16px] text-white/80 mr-8 hover:text-cyan-300 transition-colors duration-300 relative group'>
					<a href='/#home' className='relative z-10'>Home</a>
					<div className='absolute bottom-0 left-0 w-0 h-0.5 bg-gradient-to-r from-cyan-400 to-blue-400 group-hover:w-full transition-all duration-300' />
				</li>

                <li className='font-poppins font-normal cursor-pointer text-[16px] text-white/80 mr-8 hover:text-cyan-300 transition-colors duration-300 relative group'>
					<a href='/#features' className='relative z-10'>Features</a>
					<div className='absolute bottom-0 left-0 w-0 h-0.5 bg-gradient-to-r from-cyan-400 to-blue-400 group-hover:w-full transition-all duration-300' />
				</li>
                <li className='font-poppins font-normal cursor-pointer text-[16px] text-white/80 mr-8 hover:text-cyan-300 transition-colors duration-300 relative group'>
					<a href='/#product' className='relative z-10'>Product</a>
					<div className='absolute bottom-0 left-0 w-0 h-0.5 bg-gradient-to-r from-cyan-400 to-blue-400 group-hover:w-full transition-all duration-300' />
				</li>
                <li className='font-poppins font-normal cursor-pointer text-[16px] text-white/80 mr-8 hover:text-cyan-300 transition-colors duration-300 relative group'>
					<a href='/#clients' className='relative z-10'>Clients</a>
					<div className='absolute bottom-0 left-0 w-0 h-0.5 bg-gradient-to-r from-cyan-400 to-blue-400 group-hover:w-full transition-all duration-300' />
				</li>
                <li className='font-poppins font-normal cursor-pointer text-[16px] mr-8 text-white/80 hover:text-cyan-300 transition-colors duration-300 relative group'>
					<a href='/contact' className='relative z-10'>Contact Us</a>
					<div className='absolute bottom-0 left-0 w-0 h-0.5 bg-gradient-to-r from-cyan-400 to-blue-400 group-hover:w-full transition-all duration-300' />
				</li>
				{isAuthenticated && (
                    <li className='font-poppins font-normal cursor-pointer text-[16px] text-white/80 hover:text-cyan-300 transition-colors duration-300 relative group'>
                        <a href='/dashboard' className='relative z-10'>Dashboard</a>
						<div className='absolute bottom-0 left-0 w-0 h-0.5 bg-gradient-to-r from-cyan-400 to-blue-400 group-hover:w-full transition-all duration-300' />
					</li>
				)}
			</ul>

			{renderProfileButton()}

            <div className='sm:hidden flex flex-1 justify-end items-center'>
				<Sheet open={toggle} onOpenChange={setToggle}>
					<SheetTrigger asChild>
						<img
							src={menu}
							alt='menu'
							className='w-[28px] h-[28px] object-contain cursor-pointer'
						/>
					</SheetTrigger>
					<SheetContent side="right" className="glass-card elevated">
						<div className="flex flex-col space-y-4 mt-8">
							<a href='/#home' className='font-poppins font-normal text-[16px] text-white/90 hover:text-white'>
								Home
							</a>
							<a href='/#features' className='font-poppins font-normal text-[16px] text-white/90 hover:text-white'>
								Features
							</a>
							<a href='/#product' className='font-poppins font-normal text-[16px] text-white/90 hover:text-white'>
								Product
							</a>
							<a href='/#clients' className='font-poppins font-normal text-[16px] text-white/90 hover:text-white'>
								Clients
							</a>
							<a href='/contact' className='font-poppins font-normal text-[16px] text-white/90 hover:text-white'>
								Contact Us
							</a>
							{isAuthenticated && (
								<a href='/dashboard' className='font-poppins font-normal text-[16px] text-white/90 hover:text-white'>
									Dashboard
								</a>
							)}
						</div>
					</SheetContent>
				</Sheet>
			</div>
		</nav>
	);
};

export default Navbar;
