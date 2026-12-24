import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const view = read('../src/components/auth/AuthView.tsx');
const styles = read('../src/index.css');
const auth = read('../src/services/authService.ts');
const tutorAuth = read('../supabase/functions/tutor-auth/index.ts');

assert.match(view, /'tutor-signup'.*'login-select'.*'tutor-login'.*'admin-login'/, 'the public auth flow must expose tutor signup, tutor login and a separate admin login');
assert.match(view, /registerTutor\(\{[\s\S]*?fullName: cleanName[\s\S]*?password: regPassword[\s\S]*?confirmPassword: regConfirmPassword[\s\S]*?cellId: signupCellId/, 'tutor signup must submit the real cell, full name and confirmed password');
assert.match(view, /loginTutor\(\{[\s\S]*?cellId: loginCellId[\s\S]*?fullName: loginTutorName\.trim\(\)[\s\S]*?password: loginPassword/, 'tutor login must authenticate with the selected cell and registered tutor identity');
assert.match(view, /loginAdmin\(\{[\s\S]*?username: adminEmail\.trim\(\)[\s\S]*?password: adminPassword/, 'administrator login must use its own server-verified login flow');
assert.match(view, /Register as a Tutor/, 'registration must be labelled clearly for tutors');
assert.match(view, /type="email"[\s\S]*?value={regEmail}/, 'new tutor registration must collect a recovery email');
assert.match(view, /email: regEmail\.trim\(\)\.toLowerCase\(\)/, 'registration must submit the normalized recovery email');
assert.match(view, /value={tutorRecoveryEmail}/, 'tutor login must expose the recovery email field');
assert.match(view, /handlePasswordReset\(tutorRecoveryEmail\)/, 'tutor login must send password recovery requests');
assert.match(auth, /auth\.updateUser\([\s\S]*?email: recoveryEmail/, 'new recovery emails must be verified through Supabase Auth');
assert.match(auth, /resetPasswordForEmail\(email\.trim\(\)/, 'password recovery must use Supabase Auth');
assert.match(tutorAuth, /recoveryEmail[\s\S]*?email: recoveryEmail/, 'the server must persist the recovery email with the tutor profile');
assert.match(tutorAuth, /getUserById[\s\S]*?authUserData\.user\.email/, 'tutor login must continue using the active Auth email after verification');
assert.match(view, /Log In as Administrator/, 'the login selector must retain a distinct administrator option');
assert.match(tutorAuth, /role: "tutor"/, 'self-registration must always create tutor accounts');
assert.match(tutorAuth, /!\["admin", "super_admin", "national_admin"\]\.includes\(profile\.role\)/, 'administrator access must be checked server-side');
assert.match(styles, /data-auth-view="tutor-signup"/, 'tutor registration must have a dedicated responsive Stitch layout');
assert.match(styles, /data-auth-view="tutor-login"/, 'tutor login must have a dedicated responsive Stitch layout');
assert.match(styles, /data-auth-view="login-select"/, 'account-type selection must have a dedicated responsive Stitch layout');
assert.match(styles, /html\.dark \.fni-auth-portal\[data-auth-view="tutor-signup"\]/, 'tutor registration must remain readable in dark mode');
assert.match(styles, /html\.dark \.fni-auth-portal\[data-auth-view="tutor-login"\]/, 'tutor login must remain readable in dark mode');

console.log('FNI tutor registration, tutor login, administrator login and responsive theme checks passed.');

assert.match(styles, /fni-auth-card-in/, 'auth cards must use the new entrance motion');
assert.match(styles, /fni-auth-orbit/, 'auth portal must use the new subtle background motion');
assert.match(styles, /prefers-reduced-motion:reduce/, 'auth motion must respect reduced-motion preferences');
assert.match(styles, /data-auth-view="admin-login".*?fni-auth-card/s, 'administrator login must receive the refreshed card styling');


const sidebar = read('../src/components/layout/Sidebar.tsx');
const header = read('../src/components/layout/Header.tsx');
const navigationTheme = read('../src/components/layout/fniNavigationRedesign.css');
assert.match(sidebar, /id: 'messages' as AppNavTab, label: 'Messaging'/, 'administrator navigation must expose Messaging directly');
assert.match(sidebar, /fni-navigation-sidebar/, 'administrator and tutor sidebars must share the redesigned visual treatment');
assert.match(header, /fni-tutor-stitch-header/, 'administrator and tutor headers must share the Stitch visual treatment');
assert.match(navigationTheme, /\.fni-navigation-sidebar/, 'administrator portal must use the shared light navigation palette');
assert.match(navigationTheme, /html\.dark #root \.fni-navigation-sidebar/, 'shared navigation styling must retain dark-mode contrast');
console.log('Administrator shared Stitch styling and direct Communications Hub navigation checks passed.');
