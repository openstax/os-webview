import {levelForSchoolType} from '~/helpers/form-conditions';

export type RoleSnippet = {
    id: number;
    display_name: string;
    salesforce_name: string;
    level?: string;
};

type Account = {role?: string; schoolType?: string};

// Instructors have a role for each level, so their school picks between them
function isAccountRole(role: RoleSnippet, account: Account) {
    if (role.level) {
        return role.salesforce_name.toLowerCase() === account.role &&
            role.level === levelForSchoolType(account.schoolType);
    }
    return role.display_name.toLowerCase() === account.role;
}

// The role on the visitor's account starts out selected
export default function roleOption(role: RoleSnippet, account: Account) {
    const option = {label: role.display_name, value: role.salesforce_name};

    return isAccountRole(role, account) ? {...option, selected: true} : option;
}
