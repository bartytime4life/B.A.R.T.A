"""Windows only. Run Central's own install test on a package made from this repository."""
import publish  # First, because it makes Central's suite folder importable.
import test_install

if __name__ == '__main__':
    versions = publish.revisions()
    test_install.build = lambda target, transform: publish.package(target, versions, transform)
    test_install.main()
