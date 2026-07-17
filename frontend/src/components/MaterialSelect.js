import React from 'react';
import { Select, MenuItem, FormControl, styled } from '@mui/material';

const StyledFormControl = styled(FormControl)({
  width: '100%',
  '& .MuiOutlinedInput-root': {
    color: '#e8eef7',
    fontFamily: 'Inter, sans-serif',
    fontSize: '14px',
    fontWeight: 500,
    '& fieldset': {
      borderColor: 'rgba(255, 107, 53, 0.2)',
      borderWidth: '1px',
    },
    '&:hover fieldset': {
      borderColor: '#ff6b35',
      boxShadow: '0 0 20px rgba(255, 107, 53, 0.3)',
    },
    '&.Mui-focused fieldset': {
      borderColor: '#ff6b35',
      boxShadow: '0 0 20px rgba(255, 107, 53, 0.3)',
      borderWidth: '2px',
    },
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    backdropFilter: 'blur(5px)',
    borderRadius: '10px',
    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
    '&:hover': {
      backgroundColor: 'rgba(255, 107, 53, 0.1)',
    },
    '& .MuiSelect-icon': {
      color: '#ff6b35',
      right: '12px',
    },
    padding: '12px 16px',
  },
  '& .MuiOutlinedInput-input': {
    padding: '0px',
    fontSize: '13px',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
});

const StyledMenuItem = styled(MenuItem)({
  backgroundColor: 'transparent',
  color: '#a0aec0',
  fontFamily: 'Inter, sans-serif',
  fontSize: '13px',
  fontWeight: 500,
  textTransform: 'uppercase',
  letterSpacing: '0.5px',
  padding: '12px 16px',
  transition: 'all 0.2s ease',
  '&:hover': {
    backgroundColor: 'rgba(255, 107, 53, 0.15)',
    color: '#e8eef7',
  },
  '&.Mui-selected': {
    backgroundColor: 'rgba(255, 107, 53, 0.2)',
    color: '#ff6b35',
    fontWeight: 700,
    '&:hover': {
      backgroundColor: 'rgba(255, 107, 53, 0.25)',
      color: '#ff6b35',
    },
  },
});

const MaterialSelect = ({
  value,
  onChange,
  options,
  placeholder = 'Select an option',
  disabled = false,
  ...props
}) => {
  return (
    <StyledFormControl disabled={disabled} size="small" variant="outlined">
      <Select
        value={value || ''}
        onChange={onChange}
        displayEmpty
        renderValue={(selected) => {
          if (!selected || selected === '') {
            return (
              <span style={{ color: '#718096', fontWeight: 400 }}>
                {placeholder}
              </span>
            );
          }
          return selected;
        }}
        MenuProps={{
          PaperProps: {
            sx: {
              backgroundColor: 'rgba(20, 30, 60, 0.95)',
              backdropFilter: 'blur(10px)',
              border: '1px solid rgba(255, 107, 53, 0.2)',
              borderTop: 'none',
              borderRadius: '0 0 10px 10px',
              boxShadow: '0 10px 30px rgba(0, 0, 0, 0.5), 0 0 20px rgba(255, 107, 53, 0.2)',
              '& .MuiList-root': {
                padding: '8px 0',
              },
              '& ::-webkit-scrollbar': {
                width: '8px',
              },
              '& ::-webkit-scrollbar-track': {
                background: 'rgba(255, 107, 53, 0.05)',
                borderRadius: '10px',
              },
              '& ::-webkit-scrollbar-thumb': {
                background: 'linear-gradient(180deg, #ff6b35, #ff1654)',
                borderRadius: '10px',
              },
              '& ::-webkit-scrollbar-thumb:hover': {
                background: 'linear-gradient(180deg, #ff1654, #a84fbf)',
              },
            },
          },
          anchorOrigin: {
            vertical: 'bottom',
            horizontal: 'left',
          },
          transformOrigin: {
            vertical: 'top',
            horizontal: 'left',
          },
        }}
        {...props}
      >
        {Array.isArray(options) && options.length > 0 ? (
          options.map((option, idx) => (
            <StyledMenuItem key={`${option}-${idx}`} value={option}>
              {option}
            </StyledMenuItem>
          ))
        ) : (
          <StyledMenuItem disabled>No options available</StyledMenuItem>
        )}
      </Select>
    </StyledFormControl>
  );
};

export default MaterialSelect;
