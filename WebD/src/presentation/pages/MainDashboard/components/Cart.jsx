import React from 'react';
import { MdOutlineCancel } from 'react-icons/md';
import { AiOutlinePlus, AiOutlineMinus } from 'react-icons/ai';

import { useStateContext } from '../contexts/ContextProvider';
import { cartData } from '../data/dummy';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';

const Cart = () => {
	const { currentColor, handleClick } = useStateContext();

	return (
		<div className='bg-half-transparent w-full fixed nav-item top-0 right-0'>
			<Card className='float-right h-screen duration-1000 ease-in-out dark:text-gray-200 transition-all md:w-400'>
				<CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
					<CardTitle className='text-lg font-semibold'>Shopping Cart</CardTitle>
					<Button
						variant="ghost"
						size="icon"
						onClick={() => handleClick('userProfile')}
						className='text-2xl hover:drop-shadow-xl'
					>
						<MdOutlineCancel />
					</Button>
				</CardHeader>
				<CardContent className='space-y-4'>
					{cartData?.map((item, index) => (
						<div key={index} className='space-y-4'>
							<div className='flex items-center gap-5 p-4 border-b border-border'>
								<img className='rounded-lg h-20 w-24 object-cover' src={item.image} alt='' />
								<div className='flex-1'>
									<p className='font-semibold'>{item.name}</p>
									<p className='text-gray-600 dark:text-gray-400 text-sm font-semibold'>
										{item.category}
									</p>
									<div className='flex gap-4 mt-2 items-center'>
										<p className='font-semibold text-lg'>{item.price}</p>
										<div className='flex items-center border border-border rounded'>
											<Button variant="ghost" size="sm" className='p-2 text-red-600 hover:bg-red-50'>
												<AiOutlineMinus />
											</Button>
											<span className='p-2 border-x border-border text-green-600 min-w-[2rem] text-center'>
												0
											</span>
											<Button variant="ghost" size="sm" className='p-2 text-green-600 hover:bg-green-50'>
												<AiOutlinePlus />
											</Button>
										</div>
									</div>
								</div>
							</div>
						</div>
					))}
					<Separator />
					<div className='space-y-3'>
						<div className='flex justify-between items-center'>
							<p className='text-gray-500 dark:text-gray-200'>Sub Total</p>
							<p className='font-semibold'>$890</p>
						</div>
						<div className='flex justify-between items-center'>
							<p className='text-gray-500 dark:text-gray-200'>Total</p>
							<p className='font-semibold'>$890</p>
						</div>
					</div>
					<Button
						className='w-full'
						style={{
							backgroundColor: currentColor,
							color: 'white',
						}}
					>
						Place Order
					</Button>
				</CardContent>
			</Card>
		</div>
	);
};

export default Cart;

