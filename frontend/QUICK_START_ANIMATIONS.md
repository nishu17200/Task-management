# Quick Start - Modern Theme & Animations

## Installation

Framer Motion is already in `package.json`. If not installed:
```bash
npm install framer-motion
```

## Import the Modern Theme

Replace old theme imports in `src/index.js`:

```jsx
// OLD ❌
import './styles/nova-multicolor-theme.css';

// NEW ✅
import './styles/modern-light-theme.css';
```

## Use Animated Components

### 1️⃣ Animated Cards (Dashboard, Lists)

```jsx
import AnimatedCard from './components/AnimatedCard';

function MyDashboard() {
  return (
    <div>
      <AnimatedCard delay={0}>
        <h3>Card Title</h3>
        <p>This card fades in on load</p>
      </AnimatedCard>
      
      <AnimatedCard delay={1}>
        <h3>Another Card</h3>
        <p>This one has a 0.1s delay</p>
      </AnimatedCard>
    </div>
  );
}
```

### 2️⃣ Animated Buttons (Actions)

```jsx
import AnimatedButton from './components/AnimatedButton';

<AnimatedButton 
  variant="primary" 
  size="md"
  onClick={() => console.log('Clicked!')}
>
  Save Changes
</AnimatedButton>

<AnimatedButton variant="secondary" size="sm">
  Cancel
</AnimatedButton>

<AnimatedButton variant="danger">
  Delete
</AnimatedButton>
```

### 3️⃣ Stat Cards (Dashboard)

```jsx
import AnimatedStatCard from './components/AnimatedStatCard';
import { Users, CheckCircle, Clock, AlertCircle } from 'lucide-react';

function Dashboard() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      <AnimatedStatCard
        icon={Users}
        title="Total Users"
        value="2,543"
        change="+15"
        isPositive={true}
        bgColor="blue"
        delay={0}
      />
      
      <AnimatedStatCard
        icon={CheckCircle}
        title="Completed Tasks"
        value="1,234"
        change="+8"
        isPositive={true}
        bgColor="green"
        delay={1}
      />
      
      <AnimatedStatCard
        icon={Clock}
        title="Pending"
        value="89"
        change="-5"
        isPositive={false}
        bgColor="orange"
        delay={2}
      />
      
      <AnimatedStatCard
        icon={AlertCircle}
        title="Critical"
        value="5"
        change="-2"
        isPositive={true}
        bgColor="purple"
        delay={3}
      />
    </div>
  );
}
```

### 4️⃣ Loading Spinner (Async Operations)

```jsx
import LoadingSpinner from './components/LoadingSpinner';
import { useState, useEffect } from 'react';

function UserList() {
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState([]);

  useEffect(() => {
    // Simulate API call
    setTimeout(() => {
      setUsers([/* user data */]);
      setLoading(false);
    }, 2000);
  }, []);

  if (loading) {
    return <LoadingSpinner fullPage={true} message="Loading users..." />;
  }

  return (
    <div>
      {users.map(user => (
        <div key={user.id}>{user.name}</div>
      ))}
    </div>
  );
}
```

### 5️⃣ Page Transitions (Routes)

```jsx
import PageTransition from './components/PageTransition';
import { Routes, Route } from 'react-router-dom';

function App() {
  return (
    <Routes>
      <Route 
        path="/dashboard" 
        element={
          <PageTransition>
            <Dashboard />
          </PageTransition>
        } 
      />
      <Route 
        path="/tasks" 
        element={
          <PageTransition>
            <TaskList />
          </PageTransition>
        } 
      />
    </Routes>
  );
}
```

## CSS Classes for Animations

Add animation classes directly to HTML elements:

```jsx
{/* Fade in */}
<div className="fade-in">Content fades in</div>

{/* Fade in and slide up */}
<div className="fade-in-up">Slides up while fading</div>

{/* Slide from left */}
<div className="slide-in-left">Slides from left</div>

{/* Slide from right */}
<div className="slide-in-right">Slides from right</div>

{/* Slide from top */}
<div className="slide-in-down">Slides from top</div>

{/* Pulsing effect */}
<div className="pulse">Pulses continuously</div>

{/* Spinning */}
<div className="spin">Spins like a loader</div>
```

## Color Tokens (CSS Variables)

Use these throughout your components:

```css
/* Primary Colors */
var(--color-primary-blue)      /* #2563eb */
var(--color-primary-indigo)    /* #4f46e5 */
var(--color-primary-violet)    /* #7c3aed */
var(--color-primary-magenta)   /* #db2777 */
var(--color-primary-cyan)      /* #06b6d4 */

/* Neutral Colors */
var(--color-white)             /* #ffffff */
var(--color-surface)           /* #f9fafb */
var(--color-text-primary)      /* #111827 */
var(--color-text-secondary)    /* #6b7280 */
var(--color-text-tertiary)     /* #9ca3af */

/* Status Colors */
var(--color-success)           /* #10b981 */
var(--color-warning)           /* #f59e0b */
var(--color-danger)            /* #ef4444 */
var(--color-info)              /* #3b82f6 */

/* Gradients */
var(--gradient-primary)        /* Blue → Indigo → Violet → Magenta → Cyan */
var(--gradient-blue-indigo)
var(--gradient-cyan-teal)
var(--gradient-orange-pink)
var(--gradient-violet-magenta)

/* Shadows */
var(--shadow-sm)               /* Light shadow */
var(--shadow-md)               /* Medium shadow */
var(--shadow-lg)               /* Large shadow */
var(--shadow-xl)               /* Extra large shadow */
var(--shadow-hover)            /* Hover shadow */
```

## Styling Cards with Gradient Background

```jsx
<AnimatedCard style={{
  background: 'var(--gradient-primary)',
  color: 'white'
}}>
  <h3>Gradient Card</h3>
</AnimatedCard>
```

## Custom Animation Example

```jsx
import { motion } from 'framer-motion';

function CustomAnimated() {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
      whileHover={{ scale: 1.05 }}
    >
      Custom animated element
    </motion.div>
  );
}
```

## Common Patterns

### Staggered List Animation
```jsx
import { motion } from 'framer-motion';

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1
    }
  }
};

const item = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0 }
};

<motion.div variants={container} initial="hidden" animate="show">
  {items.map(i => (
    <motion.div key={i.id} variants={item}>
      {i.name}
    </motion.div>
  ))}
</motion.div>
```

### Tab Transition
```jsx
<motion.div
  key={selectedTab}
  initial={{ opacity: 0, x: 10 }}
  animate={{ opacity: 1, x: 0 }}
  exit={{ opacity: 0, x: -10 }}
  transition={{ duration: 0.3 }}
>
  {tabContent[selectedTab]}
</motion.div>
```

## Dark Theme? (Optional)

The new system is **light-only**. If you need dark mode in the future, add this to `modern-light-theme.css`:

```css
@media (prefers-color-scheme: dark) {
  :root {
    --color-surface: #111827;
    --color-text-primary: #f9fafb;
    /* ... add dark values */
  }
}
```

## Performance Tips

1. **Use `.fade-in` class** instead of custom animations for simple fades
2. **Limit simultaneous animations** - stagger components with `delay`
3. **GPU Acceleration** - animations use `transform` and `opacity` (best for performance)
4. **Reduced Motion** - automatically respected with `prefers-reduced-motion`

## Files Changed/Created

### New Files
- ✨ `src/styles/modern-light-theme.css` - Main theme system
- ✨ `src/components/AnimatedButton.js`
- ✨ `src/components/AnimatedCard.js`
- ✨ `src/components/AnimatedStatCard.js`
- ✨ `src/components/LoadingSpinner.js`
- ✨ `src/components/PageTransition.js`

### Updated Files
- 🔄 `src/styles/index.css` - Now imports modern theme

### Deprecated (Keep for reference, don't use)
- ❌ `src/styles/nova-multicolor-theme.css`
- ❌ All other old theme files (sidebar-redesign.css, etc.)

## Testing Checklist

- [ ] Dashboard loads with animated stat cards
- [ ] Cards fade in smoothly on page load
- [ ] Buttons have ripple effect on click
- [ ] Loading spinner shows during data fetch
- [ ] Page transitions are smooth between routes
- [ ] Mobile layout is responsive
- [ ] Colors match the modern palette
- [ ] Hover states work on all interactive elements
- [ ] Keyboard navigation works
- [ ] Reduced motion is respected in prefers-reduced-motion

---

**Ready to use!** Start replacing old card elements with `<AnimatedCard>` and old buttons with `<AnimatedButton>`.
