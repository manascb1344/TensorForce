import React, { useState } from 'react';
import { BsArrowUp, BsArrowDown } from 'react-icons/bs';

const ToggleButton = ({
	value,
	selected,
	onChange,
	children,
	className = '',
}) => (
	<button
		type='button'
		onClick={() => onChange(value)}
		className={`px-4 py-3 border rounded-lg transition-all duration-300 font-medium ${
			selected === value
				? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-white border-cyan-400 shadow-lg shadow-cyan-500/25 scale-105'
				: 'bg-white/5 text-gray-300 border-white/20 hover:bg-white/10 hover:text-white hover:border-cyan-400/30'
		} ${className}`}
	>
		{children}
	</button>
);

const ToggleButtonGroup = ({ value, onChange, children }) => (
	<div className='flex gap-2'>
		{React.Children.map(children, (child, index) => {
			if (React.isValidElement(child)) {
				return React.cloneElement(child, {
					selected: value,
					onChange,
					className: 'flex-1',
				});
			}
			return child;
		})}
	</div>
);

const QuickTrade = () => {
	const [tradeType, setTradeType] = useState('buy');
	const [quantity, setQuantity] = useState(1);
	const [price, setPrice] = useState(0);

	const handleTrade = () => {
		// Trade logic here
		console.log(`${tradeType} ${quantity} shares at $${price}`);
	};

	return (
        <div className='space-y-6'>
			<div>
				<label className='block text-sm font-medium text-gray-300 mb-3'>
					Trade Type
				</label>
				<ToggleButtonGroup value={tradeType} onChange={setTradeType}>
					<ToggleButton value='buy'>
						<BsArrowUp className='inline mr-2 text-lg' />
						Buy
					</ToggleButton>
					<ToggleButton value='sell'>
						<BsArrowDown className='inline mr-2 text-lg' />
						Sell
					</ToggleButton>
				</ToggleButtonGroup>
			</div>

			<div>
				<label className='block text-sm font-medium text-gray-300 mb-3'>
					Quantity
				</label>
				<input
					type='number'
					value={quantity}
					onChange={e => setQuantity(parseInt(e.target.value) || 0)}
					className='w-full px-4 py-3 bg-white/5 border border-white/20 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/50 focus:border-cyan-400/50 transition-all duration-300'
					placeholder='Enter quantity'
					min='1'
				/>
			</div>

			<div>
				<label className='block text-sm font-medium text-gray-300 mb-3'>
					Price per Share
				</label>
				<input
					type='number'
					value={price}
					onChange={e => setPrice(parseFloat(e.target.value) || 0)}
					className='w-full px-4 py-3 bg-white/5 border border-white/20 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/50 focus:border-cyan-400/50 transition-all duration-300'
					placeholder='Enter price'
					step='0.01'
					min='0'
				/>
			</div>

			<div className='glass-card elevated p-4 rounded-xl border border-white/10'>
				<div className='flex justify-between items-center'>
					<span className='text-sm text-gray-400'>Total:</span>
					<span className='text-xl font-bold text-white'>
						${(quantity * price).toFixed(2)}
					</span>
				</div>
			</div>

            <button
                onClick={handleTrade}
                className={`w-full py-4 px-6 rounded-xl font-semibold text-lg transition-all duration-300 transform hover:scale-105 shadow-lg ${
                    tradeType === 'buy'
                        ? 'bg-gradient-to-r from-green-500 to-emerald-500 hover:from-green-400 hover:to-emerald-400 text-white shadow-green-500/25'
                        : 'bg-gradient-to-r from-red-500 to-rose-500 hover:from-red-400 hover:to-rose-400 text-white shadow-red-500/25'
                }`}
            >
				{tradeType === 'buy' ? 'Buy' : 'Sell'} Shares
			</button>
		</div>
	);
};

export default QuickTrade;
