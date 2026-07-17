import React from 'react';
import SelectDropdown from './SelectDropdown';

const TEAM_OPTIONS = [
  'IT Team',
  'Account Team',
  'Social Media Team',
  'Inventory Team',
  'Marketing Team',
  'HR',
  'Order Processing Team',
  'Packaging Team',
  'Sales Team',
];

const TeamSelect = ({ value, onChange, disabled, required = false, name = 'team' }) => {
  return (
    <SelectDropdown
      name={name}
      value={value}
      onChange={onChange}
      options={TEAM_OPTIONS}
      placeholder="Select a team"
      disabled={disabled}
    />
  );
};

export default TeamSelect;
