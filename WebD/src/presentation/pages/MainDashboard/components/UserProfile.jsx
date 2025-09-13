import React from 'react';
import { MdOutlineCancel } from 'react-icons/md';
import { userProfileData } from '../data/dummy';
import { useAppContext } from '../../../providers/AppContextProvider';
import { useAuth } from '../../../hooks/useAuth';
import { useTheme } from '../../../hooks/useTheme';
import { useNavigate } from 'react-router-dom';
import svg from '../../../../assets/avatar-svgrepo-com.svg';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';

const UserProfile = () => {
	const navigate = useNavigate();
	const { isClicked, setIsClicked, handleClick } = useAppContext();
	const { user, logout } = useAuth();
	const { theme } = useTheme();

	const handleLogout = () => {
		logout();
	};

	const renderProfileItems = () => {
		return userProfileData.map((item, index) => (
			<div
				key={index}
				className='flex gap-5 p-4 hover:bg-light-gray cursor-pointer rounded-lg transition-colors'
				onClick={() => navigate(item.nav)}
			>
				<Button
					variant="ghost"
					size="icon"
					style={{
						color: item.iconColor,
						backgroundColor: item.iconBg,
					}}
					className='text-xl rounded-lg p-3 hover:bg-light-gray'
				>
					{item.icon}
				</Button>
				<div>
					<p className='font-semibold dark:text-gray-200'>{item.title}</p>
					<p className='text-gray-500 text-sm dark:text-gray-400'>
						{item.desc}
					</p>
				</div>
			</div>
		));
	};

	return (
		<Card className='nav-item absolute right-1 top-16 w-96'>
			<CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
				<CardTitle className='text-lg font-semibold'>User Profile</CardTitle>
				<Button
					variant="ghost"
					size="icon"
					onClick={() => handleClick('userProfile')}
					className='text-2xl hover:drop-shadow-xl'
				>
					<MdOutlineCancel />
				</Button>
			</CardHeader>
			<CardContent className='space-y-6'>
				<div className='flex gap-5 items-center'>
					<img
						className='rounded-full h-20 w-20'
						src={user?.picture || svg}
						referrerPolicy='no-referrer'
						alt='user-profile'
					/>
					<div style={{ maxWidth: '100%', overflow: 'hidden' }}>
						<p className='font-semibold text-xl dark:text-gray-200'>
							{user?.name || 'User'}
						</p>
						<p className='text-gray-500 text-sm dark:text-gray-400'>
							Administrator
						</p>
						<p className='text-gray-500 text-sm font-semibold dark:text-gray-400'>
							{user?.email || 'user@example.com'}
						</p>
					</div>
				</div>
				<Separator />
				<div className='space-y-0'>{renderProfileItems()}</div>
				<Separator />
				<Button
					onClick={handleLogout}
					className='w-full'
					style={{
						backgroundColor: theme.color,
						color: 'white',
					}}
				>
					Logout
				</Button>
			</CardContent>
		</Card>
	);
};

export default UserProfile;
