import React, { useState, useRef, useEffect } from 'react';
import '../styles/custom-select.css';

const CustomSelect = ({ value, onChange, disabled, options, label, placeholder, className }) => {
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (optionValue) => {
    const option = options.find(opt => opt.value === optionValue);
    if (option && !option.disabled) {
      onChange({ target: { value: optionValue } });
      setIsOpen(false);
    }
  };

  const selectedOption = options.find(opt => opt.value === value);
  const displayValue = selectedOption ? selectedOption.label : placeholder || 'Select...';

  return (
    <div ref={wrapperRef} className={`custom-select-wrapper ${className || ''}`}>
      {label && <label className="custom-select-label">{label}</label>}

      <button
        className={`custom-select-button ${isOpen ? 'open' : ''} ${disabled ? 'disabled' : ''}`}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
        type="button"
      >
        <span className="custom-select-value">{displayValue}</span>
        <span className="custom-select-arrow">▼</span>
      </button>

      {isOpen && !disabled && (
        <div className="custom-select-dropdown">
          {options.map((option) => (
            <button
              key={option.value}
              className={`custom-select-option ${value === option.value ? 'selected' : ''} ${option.disabled ? 'disabled' : ''}`}
              onClick={() => handleSelect(option.value)}
              disabled={option.disabled}
              type="button"
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default CustomSelect;
