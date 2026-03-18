import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import App from './App';

describe('Stock Record Tool', () => {
  it('renders the title', () => {
    render(<App />);
    expect(screen.getByText('股票紀錄工具')).toBeInTheDocument();
  });

  it('calculates total funding correctly with arithmetic expressions on blur', () => {
    render(<App />);
    const familyInput = screen.getByTestId('family-funding');
    const selfInput = screen.getByTestId('self-funding');
    
    fireEvent.change(familyInput, { target: { value: '10000+5000' } });
    fireEvent.blur(familyInput);
    
    fireEvent.change(selfInput, { target: { value: '5000*2' } });
    fireEvent.blur(selfInput);
    
    expect(familyInput).toHaveValue('15000');
    expect(selfInput).toHaveValue('10000');
    expect(screen.getByTestId('total-funding')).toHaveTextContent('$25,000');
  });

  it('adds a transaction and updates summary', () => {
    render(<App />);
    
    // Add funding
    const familyInput = screen.getByTestId('family-funding');
    fireEvent.change(familyInput, { target: { value: '100000' } });
    fireEvent.blur(familyInput);
    
    // Fill transaction form (Buy)
    fireEvent.change(screen.getByTestId('input-type'), { target: { value: 'buy' } });
    fireEvent.change(screen.getByTestId('input-funding-source'), { target: { value: 'family' } });
    fireEvent.change(screen.getByTestId('input-date'), { target: { value: '2023-10-01' } });
    fireEvent.change(screen.getByTestId('input-name'), { target: { value: '台積電' } });
    fireEvent.change(screen.getByTestId('input-symbol'), { target: { value: '2330' } });
    fireEvent.change(screen.getByTestId('input-price'), { target: { value: '500' } });
    fireEvent.change(screen.getByTestId('input-shares'), { target: { value: '100' } });
    
    // Submit Buy
    fireEvent.click(screen.getByTestId('submit-transaction'));

    // Fill transaction form (Sell)
    fireEvent.change(screen.getByTestId('input-type'), { target: { value: 'sell' } });
    fireEvent.change(screen.getByTestId('input-funding-source'), { target: { value: 'family' } });
    fireEvent.change(screen.getByTestId('input-date'), { target: { value: '2023-10-05' } });
    fireEvent.change(screen.getByTestId('input-name'), { target: { value: '台積電' } });
    fireEvent.change(screen.getByTestId('input-symbol'), { target: { value: '2330' } });
    fireEvent.change(screen.getByTestId('input-price'), { target: { value: '550' } });
    fireEvent.change(screen.getByTestId('input-shares'), { target: { value: '50' } });

    // Submit Sell
    fireEvent.click(screen.getByTestId('submit-transaction'));
    
    // Check family summary
    expect(screen.getByTestId('family-cost')).toHaveTextContent('$50,000'); // 500 * 100
    expect(screen.getByTestId('family-revenue')).toHaveTextContent('$27,500'); // 550 * 50
    expect(screen.getByTestId('family-profit')).toHaveTextContent('$2,500'); // (550 - 500) * 50
    
    // Remaining funds: 100000 - 50000 + 27500 = 77500
    expect(screen.getByTestId('family-remaining')).toHaveTextContent('$77,500');
    
    // Check total summary
    expect(screen.getByTestId('total-cost')).toHaveTextContent('$50,000');
    expect(screen.getByTestId('remaining-funds')).toHaveTextContent('$77,500');
    
    // Check transaction list
    expect(screen.getByText('台積電')).toBeInTheDocument();
    expect(screen.getByText('2330')).toBeInTheDocument();
    expect(screen.getByText('2023-10-01')).toBeInTheDocument();
    expect(screen.getAllByText('家人提供').length).toBeGreaterThan(0);
  });

  it('deletes a transaction and updates summary', () => {
    render(<App />);
    
    // Fill transaction form
    fireEvent.change(screen.getByTestId('input-type'), { target: { value: 'buy' } });
    fireEvent.change(screen.getByTestId('input-funding-source'), { target: { value: 'self' } });
    fireEvent.change(screen.getByTestId('input-date'), { target: { value: '2023-10-01' } });
    fireEvent.change(screen.getByTestId('input-name'), { target: { value: '台積電' } });
    fireEvent.change(screen.getByTestId('input-symbol'), { target: { value: '2330' } });
    fireEvent.change(screen.getByTestId('input-price'), { target: { value: '500' } });
    fireEvent.change(screen.getByTestId('input-shares'), { target: { value: '100' } });
    
    // Submit
    fireEvent.click(screen.getByTestId('submit-transaction'));
    
    expect(screen.getByTestId('self-cost')).toHaveTextContent('$50,000');
    
    // Delete
    const deleteButton = screen.getByLabelText('刪除');
    fireEvent.click(deleteButton);
    
    expect(screen.getByTestId('self-cost')).toHaveTextContent('$0');
    expect(screen.getByText('尚無交易紀錄')).toBeInTheDocument();
  });
});
