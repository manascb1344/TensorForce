# Contributing to TensorForce

Thank you for considering contributing to TensorForce! Contributions are what make the open-source community such an amazing place to learn, inspire, and create. Any contributions you make are greatly appreciated. Please take a moment to review this document to understand how you can contribute effectively.

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [How Can I Contribute?](#how-can-i-contribute)
  - [Reporting Bugs](#reporting-bugs)
  - [Suggesting Enhancements](#suggesting-enhancements)
  - [Submitting Pull Requests](#submitting-pull-requests)
- [Development Setup](#development-setup)
- [Style Guides](#style-guides)
- [License](#license)

## Code of Conduct

This project adheres to the Contributor Covenant [code of conduct](https://www.contributor-covenant.org/version/2/0/code_of_conduct/). By participating, you are expected to uphold this code. Please report unacceptable behavior to [zephop76593@gmail.com](mailto:zephop76593@gmail.com).

## How Can I Contribute?

### Reporting Bugs

If you find a bug in the project, please open an issue on GitHub. Include as much detail as possible to help us understand and reproduce the issue. 

### Suggesting Enhancements

We welcome suggestions for new features or improvements. Please open an issue on GitHub with the tag "enhancement" to discuss your ideas.

### Submitting Pull Requests

1. Fork the repository.
2. Create your feature branch:
   ```bash
   git checkout -b feature/AmazingFeature
   ```
3. Make your changes.
4. Commit your changes:
   ```bash
   git commit -m 'Add some Amazing Feature'
   ```
5. Push to the branch:
   ```bash
   git push origin feature/AmazingFeature
   ```
6. Open a pull request against the main repository.

## Development Setup

1. **Clone the repository:**
   ```bash
   git clone https://github.com/manascb1344/TensorForce
   cd TensorForce
   ```
2. **Environment:**
   ```bash
   cp .env.example .env
   ```
   Fill in local values; never commit `.env`.

3. **Frontend Setup:**
   ```bash
   cd WebD
   yarn install
   ```
4. **Backend Setup:**
   ```bash
   cd ../backend
   yarn install
   ```
5. **Machine Learning Setup:**
   ```bash
   cd ../ML
   python3.11 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   ```

6. **Checks before opening a PR:**
   ```bash
   cd WebD && yarn lint && yarn test && yarn build
   cd ../backend && yarn lint && yarn test
   cd ../ML && python -m compileall -q . && python -m pytest tests -q
   ```

## Style Guides

- **JavaScript/React:** Follow the repository ESLint configuration (`yarn lint`); prefer function components and hooks.
- **Python:** Follow [PEP 8](https://www.python.org/dev/peps/pep-0008/).

- **JavaScript/React:** Follow the [Airbnb JavaScript Style Guide](https://github.com/airbnb/javascript).
- **Python:** Follow [PEP 8](https://www.python.org/dev/peps/pep-0008/).

## License

By contributing, you agree that your contributions will be licensed under the MIT License.

---

We appreciate your contributions and efforts to improve TensorForce. If you have any questions, feel free to reach out to the maintainers.
