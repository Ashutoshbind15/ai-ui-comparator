import { Link } from "react-router";

const Navbar = () => {
  return (
    <nav>
      <ul className="flex gap-4">
        <li>
          <Link to="/">Home</Link>
        </li>
      </ul>
    </nav>
  );
};

export default Navbar;
