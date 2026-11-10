import { createTheme } from '@mui/material/styles'

export const muiTheme = createTheme({
  palette: {
    primary: { main: '#506249', contrastText: '#FFFBF3' },
    secondary: { main: '#C89FA4', contrastText: '#433F38' },
    error: { main: '#923C44', contrastText: '#FFFBF3' },
    background: { default: '#F0E7D6', paper: '#FFFBF3' },
    text: { primary: '#433F38', secondary: '#746B5F' },
    divider: '#DDD3C2',
  },
  typography: {
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Microsoft YaHei', sans-serif",
    button: { textTransform: 'none', fontWeight: 600 },
  },
  shape: { borderRadius: 8 },
  components: {
    MuiButtonBase: {
      styleOverrides: {
        root: { '&.Mui-focusVisible': { outline: '3px solid var(--green-strong)', outlineOffset: -3 } },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          minHeight: 40,
          whiteSpace: 'nowrap',
          '&.MuiButton-contained.Mui-focusVisible': { outlineColor: 'currentColor' },
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: { backgroundColor: '#fffefb' },
        notchedOutline: { borderColor: '#DDD3C2' },
      },
    },
  },
})
