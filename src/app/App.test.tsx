import { render, screen } from '@testing-library/react'
import App from './App'

it('renders the three-region editor shell', () => {
  render(<App />)
  expect(screen.getByTestId('toolbar')).toBeInTheDocument()
  expect(screen.getByTestId('canvas')).toBeInTheDocument()
  expect(screen.getByTestId('sidebar')).toBeInTheDocument()
  expect(screen.getByTestId('canvas')).toHaveAttribute('role', 'application')
  expect(screen.getByTestId('canvas')).toHaveAccessibleName('画布')
})
